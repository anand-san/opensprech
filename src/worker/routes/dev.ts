import { Hono } from "hono";

import { devInboxEnabled, lastSignInCode } from "../lib/dev-inbox.ts";
import { HttpError } from "../lib/errors.ts";
import type { AppEnv } from "../types.ts";

/**
 * GET /api/dev/sign-in-code?email=…: the last code sent to that address.
 * Local development only (`npm run dev`); 404 everywhere else.
 */
export const devRoutes = new Hono<AppEnv>().get("/sign-in-code", (c) => {
  if (!devInboxEnabled()) throw new HttpError(404, "not_found", "No such endpoint.");
  const code = lastSignInCode(c.req.query("email") ?? "");
  if (!code) throw new HttpError(404, "no_code", "No code has been sent to that address.");
  return c.json({ code });
});
