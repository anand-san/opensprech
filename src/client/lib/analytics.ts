/**
 * PostHog in the browser: pageviews, clicks and exceptions. posthog-js loads
 * only when the deployment has a PostHog token, so it costs nothing until then.
 *
 * People tell OpenSprech private things and bring official letters. So the screen is
 * never recorded, clicks don't carry the text that was clicked, and PostHog
 * knows a learner by their ID only.
 *
 * GDPR/ePrivacy: until someone accepts the banner (ConsentBanner), PostHog
 * stores nothing in the browser and counts visits with an anonymous
 * server-side hash. Accepting turns on cookies and `identify`.
 * Server-side events (src/worker/lib/posthog.ts) carry nobody's ID and need
 * no banner.
 */
import type { PostHog } from "posthog-js";

import type { AppConfig } from "@/shared/api.ts";

type AnalyticsUser = { id: string };

let client: PostHog | undefined;
let starting: Promise<boolean> | undefined;
let signedIn: AnalyticsUser | undefined;

/** Resolves to true once PostHog is running, false when it isn't configured. */
export function startAnalytics(config: AppConfig): Promise<boolean> {
  starting ??= (async () => {
    if (!config.analytics) return false;
    const { default: posthog } = await import("posthog-js");
    posthog.init(config.analytics.token, {
      api_host: config.analytics.host,
      ui_host: "https://eu.posthog.com",
      defaults: "2026-08-30",
      cookieless_mode: "on_reject",
      opt_out_capturing_by_default: true,
      person_profiles: "identified_only",
      capture_exceptions: true,
      disable_session_recording: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
    });
    posthog.register({ environment: config.environment });
    client = posthog;
    return true;
  })();
  return starting;
}

export type Consent = "granted" | "denied" | "pending";

export function consentStatus(): Consent {
  return client?.get_explicit_consent_status() ?? "denied";
}

export function setConsent(granted: boolean) {
  if (granted) {
    client?.opt_in_capturing();
    if (signedIn) identify(signedIn);
  } else {
    client?.opt_out_capturing();
  }
}

/** Link events to the signed-in user. Only sent with consent. */
export function identify(user: AnalyticsUser) {
  signedIn = user;
  if (consentStatus() === "granted") {
    client?.identify(user.id);
  }
}

export function resetAnalytics() {
  signedIn = undefined;
  client?.reset();
}

export function track(event: string, properties?: Record<string, unknown>) {
  client?.capture(event, properties);
}
