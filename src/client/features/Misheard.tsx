/** What the machine may have got wrong. It says so, and leaves it out: nobody has to do anything. */
import { useMutation } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button, Card, Text } from "@/design-system";
import type { Talk } from "@/shared/api.ts";
import { sentenceAround } from "@/shared/german/corrected.ts";

import { SectionTitle } from "../components/bits.tsx";
import { api, messageOf } from "../lib/api.ts";
import { practised, queryClient, talkQuery } from "../lib/queries.ts";

/** More than this, and it looks like a list of mistakes after all. */
const FIRST = 3;

export function Misheard({ talk }: { talk: Talk }) {
  const [all, setAll] = useState(false);
  const didSay = useMutation({
    mutationFn: (heard: string) => api.didSay(talk.id, heard),
    onSuccess: (updated) => {
      queryClient.setQueryData(talkQuery(talk.id).queryKey, updated);
      practised("cards", "talks");
      toast("Then it's one to fix. You'll find it above.");
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  // Where they can change something comes first
  const places = [...(talk.review?.misheard ?? [])].sort(
    (a, b) => Number(b.corrections.length > 0) - Number(a.corrections.length > 0),
  );
  if (!places.length) return null;
  const said = talk.turns.filter((turn) => turn.role === "learner").map((turn) => turn.text);
  // Two odd words in one sentence are one thing to read
  const sentences = Map.groupBy(places, ({ heard }) => sentenceAround(said, heard));
  const shown = [...sentences].slice(0, all ? undefined : FIRST);
  const hidden = sentences.size - shown.length;
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>We may have misheard this</SectionTitle>
      <Card className="gap-0 py-1 md:py-2">
        <ul className="flex flex-col divide-y divide-separator">
          {shown.map(([sentence, inside]) => {
            const held = inside.find(({ corrections }) => corrections.length);
            return (
              <li
                key={sentence}
                className="flex flex-col items-start gap-x-6 gap-y-1 py-4 md:flex-row md:items-baseline md:justify-between"
              >
                <Text>
                  We heard: <span lang="de">„{sentence}“</span>
                </Text>
                {held && (
                  <Button
                    variant="link"
                    tone="neutral"
                    className="shrink-0 text-subhead text-ink-secondary"
                    loading={didSay.isPending && didSay.variables === held.heard}
                    disabled={didSay.isPending}
                    onClick={() => didSay.mutate(held.heard)}
                  >
                    I did say that
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      {hidden > 0 && (
        <Button variant="tinted" tone="neutral" className="self-start" onClick={() => setAll(true)}>
          {hidden} more
          <ChevronDown />
        </Button>
      )}
      <Text variant="caption">
        Some of these words make no sense there, so they don't count as mistakes.
      </Text>
    </section>
  );
}
