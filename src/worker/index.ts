/**
 * The Worker. Static files (the React app in src/client) are served by
 * Cloudflare before this runs; only /api/* and /ingest/* reach it
 * (runWorkerFirst in cloudflare.config.ts).
 */
import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";

import { getAuth } from "./lib/auth.ts";
import { HttpError, errorBody, onError } from "./lib/errors.ts";
import { forgetOldGuests } from "./lib/guests.ts";
import { settleOld } from "./lib/live.ts";
import { ensureMigrated } from "./lib/migrations.ts";
import { forgetDays } from "./lib/plans.ts";
import { loadSecrets } from "./lib/secrets.ts";
import { loadSession, migrate, sameOrigin, secrets } from "./middleware.ts";
import { appointmentRoutes } from "./routes/appointments.ts";
import { billingRoutes } from "./routes/billing.ts";
import { calendarRoutes } from "./routes/calendar.ts";
import { configRoutes } from "./routes/config.ts";
import { devRoutes } from "./routes/dev.ts";
import { ingestRoutes } from "./routes/ingest.ts";
import { cardRoutes } from "./routes/cards.ts";
import { examRoutes } from "./routes/exams.ts";
import { learnerRoutes } from "./routes/learner.ts";
import { letterRoutes } from "./routes/letters.ts";
import { speechRoutes, trainingRoutes, wordRoutes } from "./routes/practice.ts";
import { planRoutes } from "./routes/plan.ts";
import { sceneRoutes, talkRoutes } from "./routes/talks.ts";
import type { AppEnv } from "./types.ts";

const app = new Hono<AppEnv>();

const tooLarge = () => {
  throw new HttpError(413, "too_large", "That's too large to send.");
};
const limitBody = bodyLimit({ maxSize: 1024 * 1024, onError: tooLarge });
/** Sound (30 s of speech is about 1 MB) and photos of letters. */
const limitMedia = bodyLimit({ maxSize: 6 * 1024 * 1024, onError: tooLarge });
const MEDIA = /^\/api\/(talks\/[^/]+\/turn|speech\/check|letters)$/;

app.use("/ingest/*", sameOrigin, limitBody);
app.route("/ingest", ingestRoutes);

const api = new Hono<AppEnv>()
  .use(
    secureHeaders({
      // JSON only: nothing here should ever render as a page or in a frame.
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      crossOriginResourcePolicy: "same-origin",
    }),
    // Answers are somebody's own, or change: no browser or proxy keeps them
    async (c, next) => {
      await next();
      if (!c.res.headers.has("cache-control")) c.header("Cache-Control", "no-store");
    },
    (c, next) => (MEDIA.test(c.req.path) ? limitMedia : limitBody)(c, next),
    sameOrigin,
    secrets,
    migrate,
  )
  .get("/health", (c) => c.json({ ok: true }))
  .route("/config", configRoutes)
  .route("/dev", devRoutes)
  // Better Auth: sign-in, sessions, and Polar checkout/portal/webhooks.
  .on(["GET", "POST"], "/auth/*", (c) => getAuth().handler(c.req.raw))
  .use(loadSession)
  .get("/me", (c) => c.json({ user: c.get("user") }))
  .route("/billing", billingRoutes)
  .route("/scenes", sceneRoutes)
  .route("/talks", talkRoutes)
  .route("/appointments", appointmentRoutes)
  .route("/calendar", calendarRoutes)
  .route("/cards", cardRoutes)
  .route("/words", wordRoutes)
  .route("/speech", speechRoutes)
  .route("/training", trainingRoutes)
  .route("/exams", examRoutes)
  .route("/letters", letterRoutes)
  .route("/plan", planRoutes)
  .route("/", learnerRoutes);

app.route("/api", api);

app.notFound((c) => c.json(errorBody("not_found", "No such endpoint."), 404));
app.onError(onError);

export default {
  fetch: app.fetch,
  /** Every hour (cloudflare.config.ts). */
  async scheduled() {
    await loadSecrets();
    await ensureMigrated(env.DB);
    await Promise.all([settleOld(env.DB), forgetOldGuests(env.DB), forgetDays(env.DB)]);
  },
} satisfies ExportedHandler<Env>;
