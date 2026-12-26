/** After a review: the way back to the cards is short when OpenSprech is on the home screen. */
import { useQuery } from "@tanstack/react-query";
import { Share, Smartphone, SquarePlus } from "lucide-react";

import { Button, Card, Text } from "@/design-system";

import { track } from "../lib/analytics.ts";
import { addToHomeScreen, useHomeScreen } from "../lib/home-screen.ts";
import { todayQuery } from "../lib/queries.ts";
import { settings, useSettings } from "../lib/settings.ts";

/** Asks once. Guests aren't asked: on an iPhone, what they did stays behind in the browser. */
export function OnHomeScreen() {
  const way = useHomeScreen();
  const { homeScreen } = useSettings();
  const { data: today } = useQuery(todayQuery);
  if (!way || homeScreen || !today || today.guest) return null;

  function answer(what: "added" | "seen" | "no") {
    track("home screen suggested", { answer: what });
    settings.set({ homeScreen: "asked" });
  }

  return (
    <section aria-label="Home screen">
      <Card className="gap-4">
        <div className="flex items-start gap-4">
          <Smartphone aria-hidden className="size-9 shrink-0 text-ink-secondary" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <Text variant="title-3" as="h2">
              Put OpenSprech on your home screen
            </Text>
            <Text variant="subhead" tone="secondary">
              It opens like an app, and your cards are one tap away.
            </Text>
          </div>
        </div>
        {way === "share" && (
          <>
            <ol className="flex flex-col divide-y divide-separator border-y border-separator">
              <li className="flex items-center gap-3 py-2.5">
                <Share aria-hidden className="size-5 shrink-0 text-accent" />
                <Text as="span" variant="subhead">
                  Tap <strong>Share</strong>. In Safari it may be behind the three dots.
                </Text>
              </li>
              <li className="flex items-center gap-3 py-2.5">
                <SquarePlus aria-hidden className="size-5 shrink-0 text-accent" />
                <Text as="span" variant="subhead">
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </Text>
              </li>
            </ol>
            <Text variant="caption">The first time you open it there, you sign in once more.</Text>
          </>
        )}
        <div className="flex flex-wrap gap-2">
          {way === "offer" ? (
            <>
              <Button
                variant="tinted"
                onClick={() =>
                  void addToHomeScreen().then((added) => answer(added ? "added" : "no"))
                }
              >
                Add it
              </Button>
              <Button variant="plain" tone="neutral" onClick={() => answer("no")}>
                No thanks
              </Button>
            </>
          ) : (
            <Button variant="tinted" tone="neutral" onClick={() => answer("seen")}>
              Got it
            </Button>
          )}
        </div>
      </Card>
    </section>
  );
}
