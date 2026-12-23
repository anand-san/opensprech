import { useState } from "react";

import { Button, Card, Text } from "@/design-system";

import { type Consent, consentStatus, setConsent } from "../lib/analytics.ts";

/** Asks once whether PostHog may use cookies (see lib/analytics.ts). */
export function ConsentBanner() {
  const [status, setStatus] = useState<Consent>(consentStatus);

  if (status !== "pending") return null;

  const answer = (granted: boolean) => {
    setConsent(granted);
    setStatus(granted ? "granted" : "denied");
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-4">
      <Card
        role="region"
        aria-label="Cookies"
        className="pointer-events-auto w-full max-w-xl gap-4 shadow-floating sm:flex-row sm:items-center"
      >
        <Text variant="subhead" className="flex-1">
          We count visits without cookies. May we also use cookies to understand how the app is used
          and fix problems faster?
        </Text>
        <div className="flex shrink-0 gap-2">
          <Button variant="plain" tone="neutral" onClick={() => answer(false)}>
            No thanks
          </Button>
          <Button variant="tinted" onClick={() => answer(true)}>
            Allow
          </Button>
        </div>
      </Card>
    </div>
  );
}
