import { useMutation } from "@tanstack/react-query";
import { Languages } from "lucide-react";

import { Button, Text } from "@/design-system";

import { api, messageOf } from "../lib/api.ts";
import { Explained } from "./bits.tsx";

/**
 * What a sentence on a card means. Whoever doesn't know what they were trying
 * to say can't put it right. Asked once, it stays on the card.
 */
export function CardMeaning({ id, meaning }: { id: string; meaning: string }) {
  const ask = useMutation({ mutationFn: () => api.cardMeaning(id) });
  const known = ask.data?.meaning || meaning;
  if (known) return <Explained tone="secondary">{known}</Explained>;
  return (
    <>
      <Button
        size="sm"
        variant="plain"
        tone="neutral"
        loading={ask.isPending}
        // The card behind it turns over when it's tapped
        onClick={(event) => {
          event.stopPropagation();
          ask.mutate();
        }}
      >
        <Languages />
        What does this mean?
      </Button>
      {ask.error && (
        <Text variant="caption" tone="danger" role="alert">
          {messageOf(ask.error)}
        </Text>
      )}
    </>
  );
}
