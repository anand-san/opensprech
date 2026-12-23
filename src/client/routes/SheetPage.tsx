/** What to take along to the real conversation: their own sentences, put right. */
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, Printer, Share } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";

import { Button, Text } from "@/design-system";
import type { Talk } from "@/shared/api.ts";
import { PURPOSES, phrasesFor } from "@/shared/content/phrases.ts";
import { correctedLine, inSentences } from "@/shared/german/corrected.ts";
import { plain, words } from "@/shared/german/text.ts";

import { LoadError, PageSkeleton } from "../components/bits.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { talkQuery } from "../lib/queries.ts";

interface Line {
  de: string;
  en?: string;
  label?: string;
}

/** Nothing is made up: how they opened, what they got wrong, what locals say. */
export function sheetOf(talk: Talk): { title: string; lines: Line[] }[] {
  const { corrections = [], dismissed = [], native = [] } = talk.review ?? {};
  const said = talk.turns
    .filter((turn) => turn.role === "learner")
    .map((turn) => correctedLine(turn.text, dismissed));
  const first = said.find((text) => words(text).length >= 4);
  const opening = first && correctedLine(first, corrections);
  const known = new Set(opening ? [plain(opening)] : []);
  const own = [
    ...inSentences(said, corrections).map((s) => s.right),
    ...native.map((n) => n.better),
  ]
    .filter((text) => words(text).length >= 3 && !plain(opening ?? "").includes(plain(text)))
    .filter((text) => !known.has(plain(text)) && known.add(plain(text)))
    .slice(0, 3);
  const phrases = phrasesFor(talk.briefing).map(({ purpose, de, en }) => ({
    label: PURPOSES[purpose],
    de,
    en,
  }));
  return [
    { title: "How you open", lines: opening ? [{ de: opening }] : [] },
    { title: "Your sentences, put right", lines: own.map((de) => ({ de })) },
    { title: "When it gets difficult", lines: phrases.slice(0, -1) },
    { title: "How you end it", lines: phrases.slice(-1).map(({ de, en }) => ({ de, en })) },
  ].filter((part) => part.lines.length);
}

export function SheetPage() {
  const { id = "" } = useParams();
  const { data: talk, error, refetch } = useQuery(talkQuery(id));
  if (error) return <LoadError error={error} retry={() => void refetch()} />;
  if (!talk) return <PageSkeleton />;
  if (!talk.review) return <Navigate to={`/app/talk/${id}`} replace />;
  return <Sheet talk={talk} />;
}

function Sheet({ talk }: { talk: Talk }) {
  const parts = sheetOf(talk);
  return (
    <article className="mx-auto flex w-full max-w-xl flex-col gap-8">
      <header className="flex flex-col gap-3">
        <Button
          size="sm"
          variant="plain"
          tone="neutral"
          className="-ml-3 self-start print:hidden"
          asChild
        >
          <Link to={`/app/talk/${talk.id}`}>
            <ArrowLeft />
            Back to the review
          </Link>
        </Button>
        <Text variant="title-1" lang="de">
          {talk.briefing.title}
        </Text>
        <Send text={asText(talk.briefing.title, parts)} />
      </header>
      {parts.map((part) => (
        <section key={part.title} className="flex flex-col gap-2 break-inside-avoid">
          <Text as="h2" variant="subhead" tone="secondary" className="font-medium">
            {part.title}
          </Text>
          <ul className="flex flex-col divide-y divide-separator border-y border-separator">
            {part.lines.map((line) => (
              <li key={line.de} className="flex items-start gap-3 py-3.5">
                <div className="flex flex-1 flex-col gap-0.5">
                  {line.label && <Text variant="caption">{line.label}</Text>}
                  <Text as="p" variant="title-3" lang="de">
                    {line.de}
                  </Text>
                  {line.en && (
                    <Text variant="subhead" tone="secondary">
                      {line.en}
                    </Text>
                  )}
                </div>
                <span className="print:hidden">
                  <SayButton text={line.de} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </article>
  );
}

const asText = (title: string, parts: ReturnType<typeof sheetOf>) =>
  [title, ...parts.map((p) => [p.title, ...p.lines.map((l) => `• ${l.de}`)].join("\n"))].join(
    "\n\n",
  );

/** Into a message to oneself on a phone, to the clipboard elsewhere. */
function Send({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const share = matchMedia("(pointer: coarse)").matches && "share" in navigator;
  return (
    <div className="flex flex-wrap gap-2 print:hidden">
      <Button
        variant="tinted"
        onClick={async () => {
          try {
            if (share) return await navigator.share({ text });
            await navigator.clipboard.writeText(text);
            setCopied(true);
          } catch {
            // Closed the share menu, or no access to the clipboard: the text is on the page
          }
        }}
      >
        {share ? <Share /> : copied ? <Check /> : <Copy />}
        {share ? "Send it to yourself" : copied ? "Copied" : "Copy it all"}
      </Button>
      <Button
        variant="plain"
        tone="neutral"
        className="pointer-coarse:hidden"
        onClick={() => print()}
      >
        <Printer />
        Print
      </Button>
    </div>
  );
}
