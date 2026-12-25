import { describe, expect, it, vi } from "vite-plus/test";

import { env } from "cloudflare:workers";
import worker from "@/worker/index.ts";
import type { AppConfig } from "@/shared/api.ts";

import { api, BASE, post, signedInUser } from "./helpers.ts";

describe("basics", () => {
  it("answers health checks with security headers", async () => {
    const response = await api("/api/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("returns JSON for unknown API paths", async () => {
    const response = await api("/api/nope");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("hides the dev-only sign-in code endpoint outside npm run dev", async () => {
    const response = await api("/api/dev/sign-in-code?email=someone@example.com");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("reports which integrations are on", async () => {
    const config = (await (await api("/api/config")).json()) as AppConfig;
    expect(config).toMatchObject({
      environment: "test",
      auth: { emailOtp: true, google: false },
      payments: { enabled: false, plans: [] },
      analytics: null,
    });
  });
});

describe("analytics proxy", () => {
  it("limits events across paths and forwards the body without session cookies", async () => {
    const limit = vi
      .fn()
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValue({ success: false });
    const bindings = { ...env, POSTHOG_TOKEN: "test", RATE_LIMITER: { limit } };
    const forward = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
    try {
      const init = post(
        { event: "sample" },
        { cookie: "session=test", "cf-connecting-ip": "192.0.2.3" },
      );
      const send = async (path: string) =>
        worker.fetch(new Request(`${BASE}${path}`, init), bindings);
      const response = await send("/ingest/e/?v=1");
      expect(response.status).toBe(200);
      const [url, options] = forward.mock.calls[0]!;
      expect(url).toBe("https://eu.i.posthog.com/e/?v=1");
      expect(new Headers(options?.headers).has("cookie")).toBe(false);
      expect(await new Response(options?.body).text()).toBe(init.body);
      expect((await send("/ingest/batch/")).status).toBe(429);
      expect(limit.mock.calls[0]).toEqual(limit.mock.calls[1]);
      expect(forward).toHaveBeenCalledTimes(1);
    } finally {
      forward.mockRestore();
    }
  });

  it("only passes on our own project's files and events", async () => {
    const forward = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
    const bindings = { ...env, POSTHOG_TOKEN: "phc_ours" };
    try {
      for (const path of ["array/phc_other/config.js", "site_app/1/x", "api/projects"]) {
        const response = await worker.fetch(new Request(`${BASE}/ingest/${path}`), bindings);
        expect(response.status).toBe(404);
      }
      expect(forward).not.toHaveBeenCalled();
    } finally {
      forward.mockRestore();
    }
  });

  it("stays closed when analytics is off", async () => {
    expect((await api("/ingest/e/", post({}))).status).toBe(404);
  });

  it("rejects cross-origin events and oversized bodies before forwarding", async () => {
    const foreign = await api("/ingest/e/", post({}, { "sec-fetch-site": "cross-site" }));
    expect(foreign.status).toBe(403);
    const large = await api("/ingest/e/", { method: "POST", body: "x".repeat(1024 * 1024 + 1) });
    expect(large.status).toBe(413);
  });
});

describe("auth", () => {
  it("takes no email codes in production while none can be sent", async () => {
    await api("/api/me");
    const before = env.APP_ENV;
    try {
      Object.assign(env, { APP_ENV: "production" });
      const ask = (path: string, email: string) =>
        api(
          `/api/auth/${path}`,
          post({ email, otp: "123456", type: "sign-in" }, { "cf-connecting-ip": "192.0.2.44" }),
        );
      for (const path of ["email-otp/send-verification-otp", "sign-in/email-otp"]) {
        expect((await ask(path, "somebody@gmail.example")).status).toBe(403);
      }
      const { emailSignIn } = await import("@/worker/lib/auth.ts");
      expect([emailSignIn(), emailSignIn("test@example.com")]).toEqual([false, true]);
    } finally {
      Object.assign(env, { APP_ENV: before });
    }
  });

  it("tells browsers not to keep private answers", async () => {
    expect((await api("/api/me")).headers.get("cache-control")).toBe("no-store");
  });

  it("treats requests without a session as signed out", async () => {
    expect(await (await api("/api/me")).json()).toEqual({ user: null });
    const today = await api("/api/today");
    expect(today.status).toBe(401);
    expect(await today.json()).toMatchObject({ error: { code: "unauthorized" } });
  });

  it("recognises a session cookie", async () => {
    const { user, headers } = await signedInUser({ email: "ada@example.com" });
    const body = (await (await api("/api/me", { headers })).json()) as { user: { id: string } };
    expect(body.user.id).toBe(user.id);
  });

  it("signs in with an emailed code", async () => {
    // Without EMAIL_FROM the email is logged instead of sent; read the code from there.
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const email = "grace@example.com";
    const sent = await api(
      "/api/auth/email-otp/send-verification-otp",
      post({ email, type: "sign-in" }),
    );
    expect(sent.status).toBe(200);
    await vi.waitFor(() => expect(log.mock.calls.flat().join("\n")).toContain(`To ${email}`));
    const code = /sign-in code is (\d{6})/.exec(log.mock.calls.flat().join("\n"))?.[1];
    log.mockRestore();
    expect(code).toBeDefined();

    const signIn = await api("/api/auth/sign-in/email-otp", post({ email, otp: code }));
    expect(signIn.status).toBe(200);
    const cookie = signIn.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const me = (await (await api("/api/me", { headers: { cookie } })).json()) as {
      user: { email: string };
    };
    expect(me.user.email).toBe(email);
  });

  it("reads a session without writing a rate limit counter", async () => {
    const count = () =>
      env.DB.prepare('SELECT COALESCE(SUM(count),0) AS n FROM "rateLimit"').first("n");
    const { headers } = await signedInUser();
    const before = await count();
    expect((await api("/api/auth/get-session", { headers })).status).toBe(200);
    expect(await count()).toBe(before);
  });

  it("allows only five codes per email in an hour across IPs", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const send = async (i: number) =>
      api(
        "/api/auth/email-otp/send-verification-otp",
        post(
          { email: i % 2 ? "Try@example.com" : "try@example.com", type: "sign-in" },
          { "cf-connecting-ip": `192.0.2.${i}` },
        ),
      );
    try {
      for (let i = 10; i < 15; i++) expect((await send(i)).status).toBe(200);
      expect((await send(15)).status).toBe(429);
      await env.DB.prepare("UPDATE starts SET at = unixepoch() - 3601 WHERE kind = 'code'").run();
      expect((await send(16)).status).toBe(200);
    } finally {
      log.mockRestore();
    }
  });

  it("rate limits wrong sign-in codes per client IP", async () => {
    const ip = { "cf-connecting-ip": "203.0.113.7" };
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const response = await api(
        "/api/auth/sign-in/email-otp",
        post({ email: "mallory@example.com", otp: "000000" }, ip),
      );
      statuses.push(response.status);
    }
    expect(statuses).toContain(429);
  });
});

describe("cross-site writes", () => {
  it("refuses writes started by a page on another site", async () => {
    const { headers } = await signedInUser();
    const from = (extra: Record<string, string>) => {
      const merged = new Headers(headers);
      for (const [name, value] of Object.entries(extra)) merged.set(name, value);
      // A text/plain body: what a form or a no-preflight fetch on another page can send.
      return { method: "POST", headers: merged, body: JSON.stringify({ cards: [{ front: "x" }] }) };
    };

    const sibling = await api("/api/cards", from({ "sec-fetch-site": "same-site" }));
    expect(sibling.status).toBe(403);
    expect(await sibling.json()).toMatchObject({ error: { code: "cross_origin" } });
    const oldBrowser = await api("/api/cards", from({ origin: "https://other.example.com" }));
    expect(oldBrowser.status).toBe(403);

    const own = await api("/api/cards", from({ "sec-fetch-site": "same-origin" }));
    expect(own.status).toBe(201);
    // curl and scripts send neither header.
    expect((await api("/api/cards", from({}))).status).toBe(201);
  });
});
