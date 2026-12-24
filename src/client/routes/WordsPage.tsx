import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  EllipsisVertical,
  FileUp,
  MessageCircle,
  Pencil,
  Search,
  Trash2,
  WalletCards,
} from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
  Textarea,
  cn,
  springs,
  textVariants,
} from "@/design-system";
import type { Card as WordCard, CardKind } from "@/shared/api.ts";
import { type Deck, DECKS } from "@/shared/content/decks.ts";
import { wordKey } from "@/shared/german/text.ts";

import { German } from "../art/gender.tsx";
import { Explained, LevelBadge, LoadError } from "../components/bits.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { KeepButton } from "../components/Words.tsx";
import { UseWords } from "../features/scenes.tsx";
import { api, messageOf } from "../lib/api.ts";
import { readCards } from "../lib/importCards.ts";
import { nextCards } from "../lib/dates.ts";
import { cardsQuery, dueQuery, practised, queryClient } from "../lib/queries.ts";

export function WordsPage() {
  const { data, error, refetch } = useQuery(cardsQuery);
  const { data: due, error: dueError, refetch: reloadDue } = useQuery(dueQuery);
  const [importing, setImporting] = useState(false);
  const cards = data?.cards;
  return (
    <>
      <PageHeader
        title="Words"
        description="Words, phrases and your own mistakes. Each one comes back just before you'd forget it."
        actions={
          <Button variant="tinted" tone="neutral" onClick={() => setImporting(true)}>
            <FileUp />
            Import
          </Button>
        }
      />
      {dueError ? (
        <LoadError error={dueError} retry={() => void reloadDue()} />
      ) : (
        <DueCard due={due?.due} nextDueAt={due?.nextDueAt} />
      )}
      {(cards?.filter((c) => c.kind !== "mistake" && c.stability < 21).length ?? 0) >= 3 && (
        <Card className="gap-4 p-5 md:flex-row md:items-center">
          <div className="flex flex-1 flex-col gap-0.5">
            <Text variant="title-3">Use them in a conversation</Text>
            <Text variant="subhead" tone="secondary">
              A scene written around four of your words. Say one, and it counts as remembered.
            </Text>
          </div>
          <UseWords variant="tinted" className="self-start md:self-auto">
            <MessageCircle />
            Start one
          </UseWords>
        </Card>
      )}
      <LookupBar />
      {error && <LoadError error={error} retry={() => void refetch()} />}
      <Tabs defaultValue="mine">
        <TabsList aria-label="Words" className="max-w-sm">
          <TabsTrigger value="mine">My cards</TabsTrigger>
          <TabsTrigger value="decks">Starter sets</TabsTrigger>
        </TabsList>
        <TabsContent value="mine" className="pt-4">
          {cards ? (
            <CardList cards={cards} />
          ) : (
            !error && <Skeleton className="h-64 rounded-card" />
          )}
        </TabsContent>
        <TabsContent value="decks" className="pt-4">
          <Decks have={new Set(cards?.map((c) => wordKey(c.front)))} />
        </TabsContent>
      </Tabs>
      <ImportDialog open={importing} onClose={() => setImporting(false)} />
    </>
  );
}

function DueCard({
  due,
  nextDueAt,
}: {
  due: number | undefined;
  nextDueAt: string | null | undefined;
}) {
  if (due === undefined) return <Skeleton className="h-36 rounded-card" />;
  if (due === 0) {
    if (!nextDueAt) return null;
    return (
      <Card variant="inset" className="p-5">
        <Text>Nothing due. {nextCards(nextDueAt)}.</Text>
      </Card>
    );
  }
  return (
    <Card variant="accent" interactive asChild className="overflow-hidden p-0">
      <Link to="/cards" className="flex-row items-center gap-1 md:gap-6">
        <span className="relative flex h-32 w-36 shrink-0 items-center justify-center md:h-36 md:w-56">
          {[2, 1, 0].map((i) => (
            <motion.span
              key={i}
              aria-hidden
              initial={{ rotate: 0, x: 0 }}
              animate={{ rotate: (i - 1) * 9, x: (i - 1) * 16 }}
              transition={{ ...springs.momentum, delay: 0.1 + i * 0.05 }}
              className={cn(
                "absolute h-24 w-18 rounded-control",
                ["bg-das", "bg-die", "bg-art-paper"][i],
              )}
            />
          ))}
        </span>
        <span className="flex flex-1 flex-col py-6">
          <span className={cn(textVariants({ variant: "title-1" }), "text-balance")}>
            {due} {due === 1 ? "card" : "cards"} due
          </span>
          <Text as="span">
            About {Math.max(1, Math.round(due / 5))} {due <= 7 ? "minute" : "minutes"}
          </Text>
        </span>
        <ArrowRight aria-hidden className="mr-5 size-6 shrink-0" />
      </Link>
    </Card>
  );
}

function LookupBar() {
  const [word, setWord] = useState("");
  const lookup = useMutation({ mutationFn: (query: string) => api.lookup(query) });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (word.trim()) lookup.mutate(word.trim());
  }
  const entry = lookup.data;
  return (
    <section className="flex flex-col gap-3">
      <form onSubmit={submit} className="flex items-end gap-2">
        <Field label="Look up a word" id="lookup" className="flex-1" size="lg">
          <Input
            value={word}
            maxLength={80}
            autoComplete="off"
            placeholder="German or your language"
            onChange={(event) => setWord(event.target.value)}
          />
        </Field>
        <Button
          type="submit"
          size="lg"
          variant="tinted"
          loading={lookup.isPending}
          disabled={!word.trim()}
        >
          <Search />
          Look up
        </Button>
      </form>
      {lookup.error && (
        <Text variant="subhead" tone="danger">
          {messageOf(lookup.error)}
        </Text>
      )}
      {entry && (
        <Card className="flex-row items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Text variant="title-2" as="p">
              <German text={entry.de} />
            </Text>
            <Explained>{entry.meaning}</Explained>
            <Text lang="de" className="mt-1">
              {entry.example}
            </Text>
            <Explained variant="subhead" tone="secondary">
              {entry.exampleMeaning}
            </Explained>
            {entry.note && <Explained variant="caption">{entry.note}</Explained>}
          </div>
          <SayButton text={entry.de} />
          <KeepButton key={entry.de} entry={entry} source="lookup" />
        </Card>
      )}
    </section>
  );
}

const KINDS: { id: CardKind | "all"; name: string }[] = [
  { id: "all", name: "All" },
  { id: "word", name: "Words" },
  { id: "phrase", name: "Phrases" },
  { id: "mistake", name: "Mistakes" },
];

const PAGE = 60;

function CardList({ cards }: { cards: WordCard[] }) {
  const [kind, setKind] = useState<CardKind | "all">("all");
  const [search, setSearch] = useState("");
  const [count, setCount] = useState(PAGE);
  const [editing, setEditing] = useState<WordCard | null>(null);
  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    return cards.filter(
      (c) =>
        (kind === "all" || c.kind === kind) &&
        (!query || `${c.front} ${c.back}`.toLowerCase().includes(query)),
    );
  }, [cards, kind, search]);

  if (!cards.length) {
    return (
      <EmptyState
        icon={<WalletCards />}
        title="No cards yet"
        description="They come from your conversations. Or start with one of the sets next door."
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Kind" className="flex flex-1 gap-1">
          {KINDS.map(({ id, name }) => (
            <Button
              key={id}
              size="sm"
              variant={kind === id ? "tinted" : "plain"}
              tone="neutral"
              aria-pressed={kind === id}
              onClick={() => setKind(id)}
            >
              {name}
            </Button>
          ))}
        </div>
        <Field id="card-search" className="w-full sm:w-56" size="sm">
          <Input
            type="search"
            aria-label="Search your cards"
            placeholder="Search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
      </div>
      <ul className="flex flex-col divide-y divide-separator rounded-card bg-surface px-4">
        {shown.slice(0, count).map((card) => (
          <CardRow key={card.id} card={card} onEdit={() => setEditing(card)} />
        ))}
        {!shown.length && (
          <li className="py-6">
            <Text tone="secondary">Nothing here.</Text>
          </li>
        )}
      </ul>
      {shown.length > count && (
        <Button
          variant="tinted"
          tone="neutral"
          className="self-center"
          onClick={() => setCount(count + PAGE)}
        >
          Show {Math.min(PAGE, shown.length - count)} more
        </Button>
      )}
      <EditDialog card={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

/** How well a card sits, as a circle that fills. */
function Memory({ stability, reps }: { stability: number; reps: number }) {
  const share = reps === 0 ? 0 : Math.min(1, 0.15 + stability / 25);
  const label = reps === 0 ? "New" : stability < 21 ? "Learning" : "Known";
  return (
    <svg viewBox="0 0 20 20" role="img" aria-label={label} className="size-4 shrink-0 -rotate-90">
      <circle cx="10" cy="10" r="9" className="fill-none stroke-fill-strong" strokeWidth="2" />
      <circle
        cx="10"
        cy="10"
        r="5"
        className="fill-none stroke-der"
        strokeWidth="10"
        pathLength={1}
        strokeDasharray={`${share} 1`}
      />
    </svg>
  );
}

function CardRow({ card, onEdit }: { card: WordCard; onEdit: () => void }) {
  const remove = useMutation({
    mutationFn: () => api.deleteCard(card.id),
    onSuccess: () => {
      queryClient.setQueryData(cardsQuery.queryKey, (old) =>
        old ? { cards: old.cards.filter((c) => c.id !== card.id) } : old,
      );
      practised("cards");
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Memory stability={card.stability} reps={card.reps} />
      <div className="flex min-w-0 flex-1 flex-col">
        {card.wrong && (
          <Text variant="caption" lang="de" className="line-through">
            {card.wrong}
          </Text>
        )}
        <Text variant="headline">
          <German text={card.front} />
        </Text>
        <Explained variant="subhead" tone="secondary">
          {(card.kind !== "mistake" && card.back) || card.why}
        </Explained>
      </div>
      <SayButton text={card.front} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            variant="plain"
            tone="neutral"
            icon
            aria-label={`More for ${card.front}`}
          >
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => remove.mutate()}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function EditDialog({ card, onClose }: { card: WordCard | null; onClose: () => void }) {
  return (
    <Dialog open={card !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {card && <EditForm key={card.id} card={card} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function EditForm({ card, onClose }: { card: WordCard; onClose: () => void }) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [example, setExample] = useState(card.example);
  const save = useMutation({
    mutationFn: () => api.editCard(card.id, { front, back, example }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["cards"] });
      onClose();
    },
  });
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <DialogTitle>Edit card</DialogTitle>
      <Field label="German" id="edit-front" error={save.error ? messageOf(save.error) : undefined}>
        <Input lang="de" value={front} maxLength={200} onChange={(e) => setFront(e.target.value)} />
      </Field>
      <Field label="Meaning" id="edit-back">
        <Input value={back} maxLength={400} onChange={(e) => setBack(e.target.value)} />
      </Field>
      <Field label="Example" id="edit-example">
        <Textarea
          lang="de"
          rows={2}
          value={example}
          maxLength={400}
          onChange={(e) => setExample(e.target.value)}
        />
      </Field>
      <DialogFooter>
        <Button type="submit" loading={save.isPending} disabled={!front.trim()}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

function Decks({ have }: { have: Set<string> }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {DECKS.map((deck) => (
        <DeckCard key={deck.id} deck={deck} have={have} />
      ))}
    </ul>
  );
}

function DeckCard({ deck, have }: { deck: Deck; have: Set<string> }) {
  const missing = deck.entries.filter((e) => !have.has(wordKey(e.de)));
  const add = useMutation({
    mutationFn: () =>
      api.addCards({
        source: `deck:${deck.id}`,
        cards: missing.map((e) => ({
          front: e.de,
          back: e.en,
          example: e.example,
          kind: /^(der|die|das) \S+$|^\S+$/.test(e.de) ? "word" : "phrase",
        })),
      }),
    onSuccess: ({ added }) => {
      toast.success(`${added} cards added`);
      practised("cards");
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  return (
    <Card asChild>
      <li>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col">
            <Text variant="title-3" lang="de">
              {deck.title}
            </Text>
            <Text variant="subhead" tone="secondary">
              {deck.en}
            </Text>
          </div>
          <LevelBadge level={deck.level} />
        </div>
        <p className="line-clamp-2 text-subhead" lang="de">
          {/* Sentences bring their own punctuation */}
          {deck.entries
            .slice(0, 6)
            .map((e) => (/[.?!…]$/.test(e.de) ? e.de : `${e.de},`))
            .join(" ")
            .replace(/,$/, "")}
        </p>
        <Button
          size="sm"
          variant="tinted"
          tone={missing.length ? "accent" : "neutral"}
          className="mt-auto self-start"
          disabled={!missing.length}
          loading={add.isPending}
          onClick={() => add.mutate()}
        >
          {missing.length ? `Add ${missing.length} cards` : "On your cards"}
        </Button>
      </li>
    </Card>
  );
}

function ImportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState("");
  const cards = useMemo(() => readCards(text), [text]);
  const add = useMutation({
    mutationFn: async () => {
      let added = 0;
      try {
        for (let i = 0; i < cards.length; i += 500) {
          added += (await api.addCards({ source: "import", cards: cards.slice(i, i + 500) })).added;
        }
      } catch (error) {
        // What went in before that stays
        if (added) {
          practised("cards");
          toast(`${added} of ${cards.length} cards added`);
        }
        throw error;
      }
      return added;
    },
    onSuccess: (added) => {
      toast.success(`${added} cards added`, {
        description: added < cards.length ? "You had the others already." : undefined,
      });
      practised("cards");
      setText("");
      onClose();
    },
  });
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bring your own words</DialogTitle>
          <DialogDescription>
            One per line: German, meaning, example. Copied from a spreadsheet, exported from Anki,
            or a file.
          </DialogDescription>
        </DialogHeader>
        <Field
          label="Your list"
          id="import-text"
          hint={cards.length ? `${cards.length} cards found` : undefined}
          error={add.error ? messageOf(add.error) : undefined}
        >
          <Textarea
            rows={7}
            value={text}
            placeholder={"der Mietvertrag; rental contract\nBescheid geben; to let someone know"}
            onChange={(event) => setText(event.target.value)}
          />
        </Field>
        <Field label="Or a file" id="import-file">
          <Input
            type="file"
            accept=".csv,.tsv,.txt,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // So the same file can be picked again after a change
              event.target.value = "";
              if (!file) return;
              if (file.size > 2_000_000) {
                toast.error("That file is too big. Split it into parts of up to 2 MB.");
              } else void file.text().then(setText);
            }}
          />
        </Field>
        <DialogFooter>
          <Button disabled={!cards.length} loading={add.isPending} onClick={() => add.mutate()}>
            {cards.length ? `Add ${cards.length} cards` : "Add cards"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
