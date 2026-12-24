/** German you can touch: any word tells you what it means here, and can be kept. */
import { useMutation } from "@tanstack/react-query";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { Fragment, useState } from "react";
import { toast } from "sonner";

import {
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
  Text,
  cn,
  focusRing,
} from "@/design-system";

import { German } from "../art/gender.tsx";
import { api, messageOf } from "../lib/api.ts";
import { practised, profileQuery, queryClient } from "../lib/queries.ts";
import { Explained } from "./bits.tsx";
import { SayButton } from "./SayButton.tsx";

export function Words({
  text,
  source = "own",
  className,
  onLookup,
}: {
  text: string;
  source?: string;
  className?: string;
  onLookup?: () => void;
}) {
  return (
    <span lang="de" className={className}>
      {text.split(/(\s+)/).map((part, i) => {
        const match = /^([^\p{L}\p{N}]*)([\p{L}\p{N}][\p{L}\p{N}'’-]*)(.*)$/su.exec(part);
        if (!match) return <Fragment key={i}>{part}</Fragment>;
        const [, before, word, after] = match as unknown as [string, string, string, string];
        return (
          // A full stop never starts a line. The word itself may still break
          <span key={i} className="whitespace-nowrap">
            {before}
            <Word word={word} sentence={text} source={source} onLookup={onLookup} />
            {after}
          </span>
        );
      })}
    </span>
  );
}

function Word({
  word,
  sentence,
  source,
  onLookup,
}: {
  word: string;
  sentence: string;
  source: string;
  onLookup: (() => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) onLookup?.();
      }}
    >
      <PopoverTrigger
        className={cn(
          "cursor-pointer whitespace-normal rounded-xs text-start decoration-current/40 decoration-dotted underline-offset-4 hover:underline data-[state=open]:bg-highlight data-[state=open]:text-highlight-foreground",
          focusRing,
        )}
      >
        {word}
      </PopoverTrigger>
      <PopoverContent className="w-72 p-4" lang="en">
        <Lookup word={word} sentence={sentence} source={source} />
      </PopoverContent>
    </Popover>
  );
}

const known = new Map<string, Awaited<ReturnType<typeof api.lookup>>>();

/** Looks the word up as soon as it's shown. */
function Lookup({ word, sentence, source }: { word: string; sentence: string; source: string }) {
  // Meanings come in the learner's language, which can change
  const language = queryClient.getQueryData(profileQuery.queryKey)?.language;
  const key = `${language}|${word}|${sentence}`;
  const [entry, setEntry] = useState(known.get(key));
  const [error, setError] = useState<string>();
  const [asked, setAsked] = useState(false);
  if (!entry && !asked) {
    setAsked(true);
    api.lookup(word, sentence.slice(0, 400)).then(
      (found) => {
        known.set(key, found);
        setEntry(found);
      },
      (cause: unknown) => setError(messageOf(cause)),
    );
  }
  if (error) return <Text variant="subhead">{error}</Text>;
  if (!entry) {
    return (
      <div className="flex flex-col gap-2" aria-busy>
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-4 w-44" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <Text as="p" variant="title-3">
          <German text={entry.de} />
        </Text>
        <SayButton text={entry.de} className="-my-1" />
      </div>
      <Explained>{entry.meaning}</Explained>
      {entry.note && (
        <Explained variant="caption" className="whitespace-pre-line">
          {entry.note}
        </Explained>
      )}
      <KeepButton
        entry={{ de: entry.de, meaning: entry.meaning, example: entry.example }}
        source={source}
        className="mt-1 self-start"
      />
    </div>
  );
}

/** Puts a word on a card. */
export function KeepButton({
  entry,
  source,
  className,
}: {
  entry: { de: string; meaning: string; example: string };
  source: string;
  className?: string;
}) {
  const keep = useMutation({
    mutationFn: () =>
      api.addCards({
        cards: [
          {
            front: entry.de,
            back: entry.meaning,
            example: entry.example,
            kind: /\s/.test(entry.de.replace(/^(der|die|das|sich) /, "")) ? "phrase" : "word",
          },
        ],
        source,
      }),
    onSuccess: () => practised("cards"),
    onError: (error) => toast.error(messageOf(error)),
  });
  return (
    <Button
      size="sm"
      variant="tinted"
      tone={keep.isSuccess ? "neutral" : "accent"}
      loading={keep.isPending}
      disabled={keep.isSuccess}
      onClick={() => keep.mutate()}
      className={className}
    >
      {keep.isSuccess ? <BookmarkCheck /> : <Bookmark />}
      {keep.isSuccess ? (keep.data.added ? "Kept" : "You have it already") : "Keep"}
    </Button>
  );
}
