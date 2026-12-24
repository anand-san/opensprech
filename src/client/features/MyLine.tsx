/** What you said last, as it was understood. On a live call you can say that it wasn't that. */
import { EarOff } from "lucide-react";
import { useState } from "react";

import { Button, Text } from "@/design-system";
import type { SceneMode } from "@/shared/api.ts";
import { NOT_UNDERSTOOD } from "@/shared/schemas.ts";

import { track } from "../lib/analytics.ts";
import type { ConversationState, Talking } from "../voice/conversation.ts";

export function MyLine({
  state,
  conversation,
  mode,
}: {
  state: ConversationState;
  conversation: Talking;
  mode: SceneMode;
}) {
  const last = state.turns.findLast((turn) => turn.role === "learner");
  const [struck, setStruck] = useState<{ position: number; text: string }>();
  // Nobody can mishear what was typed
  const [line, setLine] = useState({ position: last?.position, typed: false });
  if (line.position !== last?.position)
    setLine({ position: last?.position, typed: state.input === "text" });

  const forgotten = last?.text === NOT_UNDERSTOOD;
  const wrong =
    forgotten && !state.saying && struck?.position === last.position ? struck.text : null;
  const mine = state.saying || wrong || (forgotten ? "" : last?.text);
  if (!mine) return null;
  const canObject =
    conversation.misheard && last && !forgotten && !line.typed && state.phase === "listening";
  return (
    <div className="flex flex-col items-start gap-1">
      <Text variant="subhead" tone="secondary" lang="de">
        <span className="sr-only" lang="en">
          {wrong ? "Not what you said: " : "You said: "}
        </span>
        {wrong ? <s className="decoration-die">{mine}</s> : mine}
      </Text>
      {canObject && (
        <Button
          size="sm"
          variant="plain"
          tone="neutral"
          className="-ml-3"
          onClick={() => {
            setStruck({ position: last.position, text: last.text });
            track("line misheard");
            void conversation.misheard?.();
          }}
        >
          <EarOff />
          Not what I said
        </Button>
      )}
      {wrong && (
        <Text variant="caption" role="status">
          {mode === "in-person" ? "In a real conversation" : "On a real call"}, say:{" "}
          <span lang="de">„Nein, ich meinte …“</span>
        </Text>
      )}
    </div>
  );
}
