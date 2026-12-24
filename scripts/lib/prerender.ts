import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const script = fileURLToPath(new URL("../prerender.mjs", import.meta.url));

/** The HTML of public pages, by path. */
export async function renderPages(paths: string[]): Promise<Map<string, string>> {
  const { stdout } = await promisify(execFile)(process.execPath, [script, ...paths], {
    maxBuffer: 64 * 1024 * 1024,
    timeout: 60_000,
  });
  return new Map(Object.entries(JSON.parse(stdout) as Record<string, string>));
}
