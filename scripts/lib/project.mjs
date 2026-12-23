// Helpers shared by the scripts: .dev.vars and the cf CLI.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { existsSync, readFileSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { join } from "node:path";

export const root = new URL("../..", import.meta.url).pathname;
/** A random secret for Better Auth. */
export function randomSecret() {
  return randomBytes(32).toString("base64");
}

/** The KEY=value pairs in .dev.vars, or {} when it doesn't exist. */
export function readDevVars() {
  const path = join(root, ".dev.vars");
  if (!existsSync(path)) return {};
  const vars = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match) vars[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return vars;
}

/**
 * Runs `npx cf …`. Returns { ok, json, error, text }: `json` is the JSON the
 * command printed (cf prints JSON when its output isn't a terminal), and
 * `error` the `error` object it printed to stderr on failure, such as
 * { kind: "api", status: 404, errors: [{ code: 10007 }] }; each is undefined
 * otherwise. Pass `inherit: true` to show the output instead of capturing it.
 */
export function cf(args, { inherit = false } = {}) {
  const result = spawnSync("npx", ["cf", ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
  });
  const text = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return {
    ok: result.status === 0,
    json: parseJson(result.stdout ?? ""),
    error: parseJson(result.stderr ?? "")?.error,
    text,
  };
}

function parseJson(output) {
  const start = output.search(/^[[{]/m);
  if (start === -1) return undefined;
  try {
    return JSON.parse(output.slice(start));
  } catch {
    return undefined;
  }
}

/** Like cf(), but exits with the command's output when it fails. */
export function cfOrExit(args, what) {
  const result = cf(args);
  if (!result.ok) {
    console.error(`Couldn't ${what}:\n${result.text.trim()}`);
    process.exit(1);
  }
  return result;
}

const resolver = new Resolver();
resolver.setServers(["1.1.1.1", "1.0.0.1"]);

/** DNS lookups through Cloudflare's resolver; see waitForHealth for why. */
function lookup(hostname, options, callback) {
  resolver.resolve4(hostname).then(
    (addresses) =>
      options.all
        ? callback(
            null,
            addresses.map((address) => ({ address, family: 4 })),
          )
        : callback(null, addresses[0], 4),
    (error) => callback(error),
  );
}

/**
 * A JSON request to a deployed app, as a browser on that origin would send it.
 * Returns the status, the body as text, and the cookies it set as one
 * `cookie` header value.
 */
export function httpsJson(url, { method = "GET", body, cookie } = {}) {
  const { host, pathname, search, origin } = new URL(url);
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        host,
        path: pathname + search,
        method,
        lookup,
        timeout: 15_000,
        headers: {
          "user-agent": "agent-script",
          origin,
          ...(body && { "content-type": "application/json" }),
          ...(cookie && { cookie }),
        },
      },
      (response) => {
        let text = "";
        response.on("data", (chunk) => (text += chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode,
            text,
            cookie: (response.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]).join("; "),
          }),
        );
      },
    );
    request.on("error", reject);
    request.on("timeout", () => request.destroy(new Error(`Timed out: ${url}`)));
    request.end(body ? JSON.stringify(body) : undefined);
  });
}

/**
 * Waits until https://<host>/api/health answers 200, for up to `seconds`.
 * Looks the host up through Cloudflare's DNS (1.1.1.1), not the system
 * resolver: asking the system before a new DNS record exists makes macOS
 * cache "no such host" for up to an hour, for the browser too.
 */
export async function waitForHealth(host, seconds = 180) {
  const check = () =>
    new Promise((resolve) => {
      const request = httpsRequest(
        {
          host,
          path: "/api/health",
          lookup,
          timeout: 10_000,
          headers: { "user-agent": "provision" },
        },
        (response) => {
          response.resume();
          resolve(response.statusCode === 200);
        },
      );
      request.on("error", () => resolve(false));
      request.on("timeout", () => request.destroy());
      request.end();
    });
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (await check()) return true;
    process.stdout.write(".");
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  return false;
}
