import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";

import { MyLine } from "@/client/features/MyLine.tsx";
import type { ConversationState, Talking } from "@/client/voice/conversation.ts";
import { NOT_UNDERSTOOD } from "@/shared/schemas.ts";

const HEARD = "Kann ich mit Barr sein?";

const html = (state: Partial<ConversationState> & { text?: string }, live = true) =>
  renderToStaticMarkup(
    createElement(MyLine, {
      mode: "in-person",
      conversation: (live ? { misheard: async () => {} } : {}) as Talking,
      state: {
        phase: "listening",
        saying: "",
        input: "voice",
        turns: [
          { position: 0, role: "partner", text: "Zahlen Sie bar?" },
          { position: 1, role: "learner", text: state.text ?? HEARD },
          { position: 2, role: "partner", text: "Wie bitte?" },
        ],
        ...state,
      } as ConversationState,
    }),
  );

it("lets them say that it wasn't that, once it's their turn", () => {
  expect(html({})).toContain("Not what I said");
  expect(html({ phase: "speaking" })).toContain(HEARD);
  expect(html({ phase: "speaking" })).not.toContain("Not what I said");
  // Nobody can mishear what was typed
  expect(html({ input: "text" })).not.toContain("Not what I said");
  expect(html({}, false)).toContain(HEARD);
  expect(html({}, false)).not.toContain("Not what I said");
});

it("shows nothing for a line that nobody understood", () => {
  expect(html({ text: NOT_UNDERSTOOD })).toBe("");
  expect(html({ text: NOT_UNDERSTOOD, saying: "Kann ich" })).toContain("Kann ich");
});
