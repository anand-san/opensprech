import { useQuery } from "@tanstack/react-query";
import { CalendarHeart, Dices } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";

import {
  Badge,
  Button,
  Card,
  List,
  ListItem,
  ListSection,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Text,
  cn,
  focusRing,
  pressable,
} from "@/design-system";
import type { Level, TalkSummary } from "@/shared/api.ts";

import { ScenePoster } from "../art/ScenePoster.tsx";
import { CHECK_FAILED, LoadError } from "../components/bits.tsx";
import { RehearseDialog } from "../features/rehearse.tsx";
import { SceneTile, StartProblem, useStartTalk } from "../features/scenes.tsx";
import { shortDay } from "../lib/dates.ts";
import { scenesQuery, talksQuery, todayQuery } from "../lib/queries.ts";
import { settings, useSettings } from "../lib/settings.ts";

const LEVELS: Level[] = ["A1", "A2", "B1", "B2"];
/** Filters that go across the themes. The themes have German names. */
const ACROSS: Record<string, string> = {
  all: "Everything",
  phone: "On the phone",
  english: "They answer in English",
};

const LOVE = "Liebe & Beziehung";

/** Your partner is the same person every time, so it should be the right one. */
function WhoIsIt() {
  const { partner } = useSettings();
  return (
    <div className="flex flex-col gap-4 rounded-card bg-surface p-5 md:flex-row md:items-center md:justify-between md:p-6">
      <div className="flex flex-col gap-1">
        <Text variant="title-3">At home, on a date, on holiday</Text>
        <Text variant="subhead" tone="secondary">
          Your partner is the same person in all of these scenes. Your choice is kept on this
          device, not in your account.
        </Text>
      </div>
      <Tabs
        value={partner ?? ""}
        onValueChange={(chosen) => settings.set({ partner: chosen as "female" | "male" })}
      >
        <TabsList aria-label="Your partner" className="w-full md:w-60">
          <TabsTrigger value="female">A woman</TabsTrigger>
          <TabsTrigger value="male">A man</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}

export function SpeakPage() {
  const { data, error, refetch } = useQuery(scenesQuery);
  const { data: today } = useQuery(todayQuery);
  const [params, setParams] = useSearchParams();
  const [level, setLevel] = useState<Level | "all">();
  const [category, setCategory] = useState<string>("all");
  const rehearsing = params.has("rehearse");

  const mine = today?.profile.level;
  const shownLevel = level ?? mine ?? "A2";
  const scenes = data?.scenes ?? [];
  const [everything, ...across] = Object.keys(ACROSS);
  const themes = [everything!, LOVE, ...across, ...scenes.map((s) => s.category)];
  const shown = scenes.filter(
    (s) =>
      (shownLevel === "all" || s.level === shownLevel) &&
      (category === "all" ||
        (category === "phone"
          ? s.mode !== "in-person"
          : category === "english"
            ? s.english
            : s.category === category)),
  );

  // You don't choose who speaks to you on the train either. Calls you make
  // yourself are left out: for those you'd have to know what you want.
  const strangers = scenes.filter(
    (s) => s.mode !== "outgoing-call" && s.level === (shownLevel === "all" ? mine : shownLevel),
  );
  const surprise = useStartTalk({ blind: true });
  const start = useStartTalk();
  const starting = start.isPending && start.variables.kind === "scene" && start.variables.sceneId;
  const pace = today?.profile.pace ?? "patient";
  function meetSomeone() {
    const fresh = strangers.filter((s) => s.played === 0);
    const from = fresh.length ? fresh : strangers;
    const scene = from[Math.floor(Math.random() * from.length)];
    if (scene) surprise.mutate({ kind: "scene", sceneId: scene.id, pace });
  }

  return (
    <>
      <PageHeader
        title="Speak"
        description="Everyday scenes where something doesn't go to plan. You talk your way through."
        actions={
          <Button
            variant="tinted"
            tone="neutral"
            onClick={meetSomeone}
            loading={surprise.isPending}
            disabled={!strangers.length}
          >
            <Dices />
            Surprise me
          </Button>
        }
      />
      <Card variant="accent" className="gap-4 p-5 md:flex-row md:items-center md:p-6">
        <CalendarHeart aria-hidden className="size-10 shrink-0 max-md:hidden" />
        <div className="flex flex-1 flex-col gap-1">
          <Text variant="title-2">Something real coming up?</Text>
          <Text>
            Describe the appointment or the call, and have it here first. Is it about a letter?{" "}
            <Link
              to="/app/letters"
              className={cn("rounded-xs underline underline-offset-4", focusRing)}
            >
              Start with a photo of it
            </Link>
            .
          </Text>
        </div>
        <Button onClick={() => setParams({ rehearse: "1" })}>Rehearse it</Button>
      </Card>

      <section className="flex flex-col gap-5">
        <div className="flex flex-col-reverse gap-3 md:flex-row md:items-start">
          <div
            role="group"
            aria-label="Theme"
            className="-mx-4 flex gap-2 md:flex-1 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0"
          >
            {[...new Set(themes)].map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => setCategory(name)}
                lang={ACROSS[name] ? "en" : "de"}
                className={cn(
                  "h-9 shrink-0 rounded-full px-3.5 text-subhead font-medium transition-colors",
                  category === name ? "bg-ink text-canvas" : "bg-fill text-ink hover:bg-fill-hover",
                  focusRing,
                  pressable,
                )}
              >
                {ACROSS[name] ?? name}
              </button>
            ))}
          </div>
          <Select value={shownLevel} onValueChange={(value) => setLevel(value as Level | "all")}>
            <SelectTrigger aria-label="Level" className="w-full shrink-0 md:w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVELS.map((l) => (
                <SelectItem key={l} value={l}>
                  {l === mine && today?.profile.levelKnown ? `${l} (yours)` : l}
                </SelectItem>
              ))}
              <SelectItem value="all">All levels</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {category === LOVE && <WhoIsIt />}
        {error && <LoadError error={error} retry={() => void refetch()} />}
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
          {!data &&
            !error &&
            Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-4/3 rounded-card" />
            ))}
          {shown.map((scene) => (
            <SceneTile
              key={scene.id}
              scene={scene}
              starting={starting === scene.id}
              disabled={start.isPending}
              onOpen={() => start.mutate({ kind: "scene", sceneId: scene.id, pace })}
            />
          ))}
        </div>
        {data && shown.length === 0 && (
          <div className="flex flex-col items-start gap-2">
            <Text tone="secondary">No {shownLevel} scene about this yet.</Text>
            <Button variant="tinted" size="sm" onClick={() => setLevel("all")}>
              Show all levels
            </Button>
          </div>
        )}
      </section>

      <History />
      <StartProblem
        error={start.error ?? surprise.error}
        onClose={() => {
          start.reset();
          surprise.reset();
        }}
      />
      <RehearseDialog open={rehearsing} onClose={() => setParams({}, { replace: true })} />
    </>
  );
}

const OUTCOMES: Record<
  NonNullable<TalkSummary["outcome"]>,
  { tone: "success" | "warning" | "neutral"; text: string }
> = {
  reached: { tone: "success", text: "Done" },
  partly: { tone: "warning", text: "Halfway" },
  missed: { tone: "neutral", text: "Not yet" },
};

function historyDescription(talk: TalkSummary) {
  const day = shortDay(talk.startedAt);
  if (talk.status !== "done") return `${day}, still open`;
  if (talk.checkFailed) return `${day}. ${CHECK_FAILED}`;
  if (talk.corrections) return `${day}, ${talk.corrections} to fix`;
  return talk.checkFailed === false ? `${day}, nothing to fix` : day;
}

function History() {
  const { data, error, refetch } = useQuery(talksQuery);
  const [all, setAll] = useState(false);
  if (error && !data) return <LoadError error={error} retry={() => void refetch()} />;
  const talks = data?.talks ?? [];
  if (!talks.length) return null;
  return (
    <ListSection title="Your conversations">
      <List>
        {talks.slice(0, all ? undefined : 5).map((talk) => (
          <ListItem
            key={talk.id}
            asChild
            leading={
              <ScenePoster motif={talk.motif} seed={talk.id} className="h-9 w-12 rounded-xs" />
            }
            title={<span lang="de">{talk.title}</span>}
            description={historyDescription(talk)}
            trailing={
              talk.outcome && (
                <Badge tone={OUTCOMES[talk.outcome].tone}>{OUTCOMES[talk.outcome].text}</Badge>
              )
            }
            chevron
          >
            <Link to={talk.status === "done" ? `/app/talk/${talk.id}` : `/talk/${talk.id}`} />
          </ListItem>
        ))}
      </List>
      {talks.length > 5 && !all && (
        <Button
          variant="plain"
          tone="neutral"
          size="sm"
          className="self-start"
          onClick={() => setAll(true)}
        >
          Show all {talks.length}
        </Button>
      )}
    </ListSection>
  );
}
