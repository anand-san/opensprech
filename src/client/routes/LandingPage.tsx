import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { Fragment, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  AlertDescription,
  Button,
  Text,
  cn,
  focusRing,
  pressable,
  springs,
} from "@/design-system";
import { DOORSTEP } from "@/shared/content/doorstep.ts";
import { articlePath } from "@/shared/content/article-links.ts";
import { CANCEL, FAQ, FRONT_PAGE, GO_ON, SCENE_COUNT, SITUATIONS } from "@/shared/content/front.ts";
import { LANGUAGE_CODES, LANGUAGES } from "@/shared/languages.ts";

import { Portrait, stageOf } from "../art/Portrait.tsx";
import { ScenePoster } from "../art/ScenePoster.tsx";
import { PlanCards } from "../components/PlanCards.tsx";
import { PublicPage } from "../components/PublicPage.tsx";
import { useGuestTalk, useGuestVisit } from "../features/guest.ts";
import {
  GenderGame,
  LanguageWheel,
  LetterDemo,
  LiveDemo,
  OneMistake,
} from "../features/landing-demo.tsx";
import { isLimit, messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { configQuery } from "../lib/queries.ts";
import { load } from "../pages.ts";

const RehearseDialog = lazy(async () => {
  const { RehearseDialog } = await load(() => import("../features/rehearse.tsx"));
  return { default: RehearseDialog };
});

interface Ways {
  start: ReturnType<typeof useGuestTalk>;
  tapped: string | undefined;
  onTap: (what: string) => void;
}

export function LandingPage() {
  const start = useGuestTalk();
  // What was tapped last, a door's label or a person's scene: the answer belongs there
  const [tapped, setTapped] = useState<string>();
  // The dialog keeps its words while it closes
  const [rehearsal, setRehearsal] = useState<{ open: boolean; situation: string }>();
  const rehearse = (situation = "") => setRehearsal({ open: true, situation });
  // Ready before somebody taps "Something else"
  useEffect(() => {
    const timer = setTimeout(() => void import("../features/rehearse.tsx").catch(() => {}), 2000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <PublicPage>
      <Hero start={start} tapped={tapped} onTap={setTapped} rehearse={rehearse} />
      <People start={start} tapped={tapped} onTap={setTapped} />
      <Rehearse limited={start.limit !== null} rehearse={rehearse} />
      <Mistake />
      <Letters />
      <Scenes />
      <Exam />
      <Genders />
      <Languages />
      <Prices />
      <Questions />
      <LastWord limited={start.limit !== null} />
      {rehearsal && (
        <Suspense fallback={null}>
          <RehearseDialog
            open={rehearsal.open}
            initial={rehearsal.situation}
            onClose={() => setRehearsal({ ...rehearsal, open: false })}
          />
        </Suspense>
      )}
    </PublicPage>
  );
}

function Section({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn("mx-auto w-full max-w-6xl scroll-mt-8 px-4 py-14 md:px-8 md:py-24", className)}
    >
      {children}
    </section>
  );
}

function Hero(props: Ways & { rehearse: () => void }) {
  return (
    <Section className="grid gap-x-16 gap-y-8 pt-3 pb-14 md:grid-cols-[1.05fr_1fr] md:pt-10">
      <div className="@container flex flex-col justify-center gap-5 md:gap-9">
        <div className="flex flex-col gap-3 md:gap-6">
          <Headline />
          <Text className="max-w-lg text-pretty text-ink-secondary md:text-title-3 md:font-normal">
            <span className="font-medium text-ink">{FRONT_PAGE.what}</span> {FRONT_PAGE.how}
          </Text>
        </div>
        <Doors {...props} />
      </div>
      <LiveDemo />
    </Section>
  );
}

/** Marked the way the app marks your sentences: what's wrong, and what's right. */
function Headline() {
  return (
    <Text
      variant="display"
      className="text-[10.4cqw] leading-[1.05] font-bold tracking-[-0.028em] md:text-[min(12cqw,4.25rem)]"
    >
      <span className="block">
        Say it{" "}
        <span className="underline decoration-die decoration-wavy decoration-from-font underline-offset-[0.14em] [text-decoration-skip-ink:none]">
          wrong
        </span>{" "}
        here.
      </span>{" "}
      <span className="block">
        Get it <span className="text-accent">right</span> out there.
      </span>
    </Text>
  );
}

const DOORS: { label: string; to: { sceneId: string } | { exam: "theirs" } }[] = [
  { label: "The heating is broken", to: { sceneId: "hausverwaltung-heizung-kalt" } },
  { label: "I need a doctor", to: { sceneId: "hausarzt-neuer-termin" } },
  { label: "I have to register", to: { sceneId: "buergeramt-anmeldung" } },
  { label: "I have a first date", to: { sceneId: "date-erstes-treffen" } },
  { label: "I have a speaking exam", to: { exam: "theirs" } },
];

/** No sign-up in the way: one tap, and you're reading what it's about. */
function Doors({ start, tapped, onTap, rehearse }: Ways & { rehearse: () => void }) {
  const { data: session } = authClient.useSession();
  const account = session && !session.user.isAnonymous;
  const message = useRef<HTMLDivElement>(null);
  // The people further down are gone then, and with them the place that was tapped
  const turnedAway = start.isError && start.limit !== null;
  useEffect(() => {
    if (!turnedAway) return;
    // The button that had the focus is gone
    message.current?.focus({ preventScroll: true });
    message.current?.scrollIntoView({ block: "center" });
  }, [turnedAway]);

  function open({ label, to }: (typeof DOORS)[number]) {
    onTap(label);
    start.mutate(to);
  }

  if (start.limit) {
    return (
      <div
        id="talk"
        ref={message}
        tabIndex={-1}
        className="flex flex-col items-start gap-4 outline-none"
        role="status"
      >
        <Text variant="title-2">{start.limit}</Text>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="lg">
            <Link to="/sign-in">Sign in for free</Link>
          </Button>
          {start.isGuest && !start.examLimit && (
            <Button
              size="lg"
              variant="tinted"
              tone="neutral"
              loading={start.isPending}
              onClick={() => start.mutate({ exam: "theirs" })}
            >
              Try an exam task
            </Button>
          )}
        </div>
        {start.error && messageOf(start.error) !== start.limit && <Trouble error={start.error} />}
      </div>
    );
  }
  const door =
    "h-control-md px-3.5 text-subhead font-semibold md:h-control-lg md:px-5 md:text-body";
  return (
    <div id="talk" className="flex scroll-mt-8 flex-col gap-3 md:gap-4">
      <Text variant="title-2" id="door-question">
        {FRONT_PAGE.question}
      </Text>
      <div role="group" aria-labelledby="door-question" className="flex flex-wrap gap-2">
        {DOORS.map((each) => {
          const starting = start.isPending && tapped === each.label;
          return (
            <Button
              key={each.label}
              disabled={start.isPending}
              aria-busy={starting}
              onClick={() => open(each)}
              className={cn(door, starting && "animate-pulse disabled:opacity-100")}
            >
              {each.label}
            </Button>
          );
        })}
        <Button
          variant="tinted"
          tone="neutral"
          disabled={start.isPending}
          onClick={() => rehearse()}
          className={door}
        >
          Something else
        </Button>
        {!account && (
          <Text variant="subhead" className="-ml-0.5 self-center md:mt-1 md:ml-0 md:basis-full">
            {FRONT_PAGE.free}
          </Text>
        )}
      </div>
      {!account && (
        <Text variant="subhead">
          Not sure where to start?{" "}
          <Button variant="link" className="text-subhead" asChild>
            <Link to="/welcome">Make a learning plan</Link>
          </Button>
        </Text>
      )}
      {start.error && DOORS.some((each) => each.label === tapped) && (
        <Trouble error={start.error} />
      )}
    </div>
  );
}

/** Why it didn't start, and what works instead. */
function Trouble({ error }: { error: Error }) {
  const { data: session } = authClient.useSession();
  const account = session && !session.user.isAnonymous;
  return (
    <Alert tone={isLimit(error) ? "accent" : "danger"}>
      <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex-1">{messageOf(error)}</span>
        {isLimit(error) && (
          <Button size="sm" asChild>
            <Link to={account ? "/app" : "/sign-in"}>
              {account ? "See what else you can do" : "Sign in for free"}
            </Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

/** The faces behind the doors, and two easier ones to begin with. */
function People({ start, tapped, onTap }: Ways) {
  if (start.limit) return null;
  return (
    <Section className="flex flex-col gap-6 pt-6 md:gap-8 md:pt-10">
      <div className="flex max-w-2xl flex-col gap-2">
        <Text variant="title-1" as="h2">
          Who do you want to talk to?
        </Text>
        <Text tone="secondary">
          First you read what it's about. Nobody hears you until you start. Five minutes, out loud
          or typed.
        </Text>
      </div>
      {start.error && DOORSTEP.some((each) => each.sceneId === tapped) && (
        <Trouble error={start.error} />
      )}
      <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none] md:-mx-8 md:scroll-px-8 md:px-8 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
        {DOORSTEP.map(({ sceneId, level, person, title, text }) => {
          const starting = start.isPending && tapped === sceneId;
          return (
            <li key={sceneId} className="flex w-56 shrink-0 snap-start lg:w-auto">
              <button
                type="button"
                disabled={start.isPending}
                aria-busy={starting}
                onClick={() => {
                  onTap(sceneId);
                  start.mutate({ sceneId });
                }}
                className={cn(
                  "group flex flex-col overflow-hidden rounded-card bg-surface text-left disabled:opacity-60",
                  starting && "animate-pulse disabled:opacity-100",
                  focusRing,
                  pressable,
                )}
              >
                <span
                  className="block overflow-hidden"
                  style={{ backgroundColor: stageOf(person).background }}
                >
                  <Portrait
                    person={person}
                    className="w-full origin-bottom transition-transform duration-500 ease-spring group-hover:scale-105"
                  />
                </span>
                <span className="flex flex-1 flex-col gap-1 p-4">
                  <Text as="span" variant="caption">
                    {person.name}, {level}
                  </Text>
                  <Text as="span" variant="title-3" lang="de">
                    {title}
                  </Text>
                  <Text as="span" variant="subhead" tone="secondary" className="text-pretty">
                    {text}
                  </Text>
                  <Text
                    as="span"
                    variant="headline"
                    tone="accent"
                    className="mt-auto flex items-center gap-1.5 pt-2"
                  >
                    {starting ? "One moment" : "See the scene"}
                    <ArrowRight aria-hidden className="size-4" />
                  </Text>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** Why it's worth coming back: the same mistake, four times, and the last time it's gone. */
function Mistake() {
  return (
    <Section className="flex flex-col gap-8 md:gap-12">
      <div className="grid gap-4 md:grid-cols-2 md:items-end md:gap-16">
        <Text variant="title-1" as="h2">
          What happens to a mistake
        </Text>
        <Text tone="secondary">
          Nobody corrects you while you talk. You fix it afterwards, out loud. In {GO_ON} of the
          scenes there's a second call, and the person remembers what you said. Get something right
          that was wrong before, and your review can show you both.
        </Text>
      </div>
      <OneMistake />
    </Section>
  );
}

function Letters() {
  const visit = useGuestVisit();
  return (
    <Section className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
      <div className="flex flex-col items-start gap-4">
        <Text variant="title-1" as="h2">
          A letter nobody understands? Take a photo.
        </Text>
        <Text tone="secondary">
          You'll know what it wants, by when, and how to answer. Then practise the phone call about
          it, before you make the real one.
        </Text>
        <Button
          size="lg"
          variant="tinted"
          loading={visit.isPending}
          onClick={() => visit.mutate("/app/letters")}
        >
          Try it with your letter
        </Button>
        {visit.error && (
          <Text variant="subhead" role="status">
            {messageOf(visit.error)}
          </Text>
        )}
      </div>
      <LetterDemo />
    </Section>
  );
}

const MOTIFS =
  "stamp tooth key phone bread train parcel bike pill calendar house candle ticket coin scissors pair".split(
    " ",
  );

function Scenes() {
  return (
    <div className="overflow-hidden py-10 md:py-16">
      <Section className="py-0 pb-8 md:py-0 md:pb-12">
        <div className="grid gap-4 md:grid-cols-2 md:items-end md:gap-16">
          <Text variant="title-1" as="h2">
            {SCENE_COUNT} scenes from life in Germany, and in every one something goes wrong
          </Text>
          <Text tone="secondary">
            The machine eats your bottles. The doctor has no appointments. You've forgotten your
            anniversary. You order in German, and they answer in English. That's when textbook
            sentences run out, so that's what you practise.
          </Text>
        </div>
      </Section>
      <div aria-hidden className="flex flex-col gap-3">
        {[MOTIFS.slice(0, 8), MOTIFS.slice(8)].map((row, r) => (
          <motion.div
            key={r}
            className="flex w-max gap-3"
            initial={{ x: r ? "-22%" : "0%" }}
            whileInView={{ x: r ? "-10%" : "-12%" }}
            viewport={{ amount: 0.2 }}
            transition={{ ...springs.default, visualDuration: 2.4 }}
          >
            {[...row, ...row].map((motif, i) => (
              <ScenePoster
                key={i}
                motif={motif}
                seed={`${motif}${r}${i % 8}`}
                className="h-28 w-37 shrink-0 md:h-40 md:w-53"
              />
            ))}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function Rehearse({
  limited,
  rehearse,
}: {
  /** The one conversation without an account is used up. */
  limited: boolean;
  rehearse: (situation?: string) => void;
}) {
  return (
    <div className="surface-accent bg-surface text-ink">
      <Section className="grid gap-8 md:grid-cols-2 md:gap-16">
        <div className="flex flex-col items-start justify-center gap-4">
          <Text variant="title-1" as="h2">
            Appointment on Thursday? Have it on Wednesday first.
          </Text>
          <Text>
            Describe the conversation you're dreading, in any language. OpenSprech builds it, with
            the person you'll meet and the thing that might go wrong. Go through it until it's
            boring. With a free account you also get a sheet to take along, with your own sentences
            put right.
          </Text>
          {limited ? (
            <Button size="lg" asChild>
              <Link to="/sign-in">Sign in and rehearse yours</Link>
            </Button>
          ) : (
            <Button size="lg" onClick={() => rehearse()}>
              Describe yours
            </Button>
          )}
        </div>
        <ul className="flex flex-col justify-center divide-y divide-separator border-y border-separator">
          {SITUATIONS.map((line) => (
            <li key={line}>
              {limited ? (
                <Text variant="title-3" as="p" className="py-4 font-normal">
                  {line}
                </Text>
              ) : (
                <button
                  type="button"
                  onClick={() => rehearse(line)}
                  className={cn(
                    "group flex w-full items-center justify-between gap-4 py-4 text-left",
                    focusRing,
                  )}
                >
                  <Text variant="title-3" as="span" className="font-normal">
                    {line}
                  </Text>
                  <ArrowRight
                    aria-hidden
                    className="size-5 shrink-0 transition-transform duration-300 ease-spring group-hover:translate-x-1 motion-reduce:transition-none"
                  />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function Exam() {
  const visit = useGuestVisit();
  return (
    <Section className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
      <div className="order-last flex flex-col gap-5 rounded-card bg-surface p-6 md:order-first md:p-8">
        <Text variant="subhead" tone="secondary">
          Example: Goethe B1, speaking
        </Text>
        <Text variant="display" as="p" numeric>
          57–73%
        </Text>
        <div aria-hidden className="relative mb-6 h-4 bg-fill">
          <motion.div
            className="absolute inset-y-0 bg-das"
            initial={{ left: "0%", width: "0%" }}
            whileInView={{ left: "57%", width: "16%" }}
            viewport={{ once: true }}
            transition={{ ...springs.default, visualDuration: 1 }}
          />
          <span className="absolute -inset-y-1.5 left-[60%] w-0.5 bg-ink" />
          <Text
            as="span"
            variant="caption"
            className="absolute top-full left-[60%] mt-1.5 -translate-x-1/2 whitespace-nowrap"
          >
            60% to pass
          </Text>
        </div>
        <Text variant="headline">
          It could go either way. Put the verb at the end after weil and dass: it came up three
          times.
        </Text>
        <Text variant="caption">
          An AI's estimate. We haven't compared it with real results yet.
        </Text>
      </div>
      <div className="flex flex-col gap-4">
        <Text variant="title-1" as="h2">
          Am I ready for the exam?
        </Text>
        <Text tone="secondary">
          Practise the speaking and writing parts of Goethe A1 to B2, telc B1 and the DTZ, with a
          partner who has time at eleven at night. You get a range instead of a flattering number,
          the reasons for it, and the one change that's worth the most points.
        </Text>
        <Button
          variant="tinted"
          size="lg"
          className="self-start"
          loading={visit.isPending}
          onClick={() => visit.mutate("/app/exam")}
        >
          Try an exam task
        </Button>
        {visit.error && (
          <Text tone="danger" role="alert">
            {messageOf(visit.error)}
          </Text>
        )}
      </div>
    </Section>
  );
}

function Genders() {
  return (
    <Section className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
      <div className="flex flex-col gap-4">
        <Text variant="title-1" as="h2">
          der is a circle. die is a square. das is a triangle.
        </Text>
        <Text tone="secondary">
          Every noun in OpenSprech wears its shape and colour, on every card, in every word you look
          up. After a while you see the shape before you think of the rule. Try it.
        </Text>
      </div>
      <GenderGame />
    </Section>
  );
}

function Languages() {
  return (
    <Section className="grid items-center gap-6 border-y border-separator md:grid-cols-2 md:gap-16 md:py-16">
      <div className="flex flex-col gap-2">
        <Text variant="title-1" as="h2">
          The why, in your language
        </Text>
        <Text tone="secondary">
          You speak German. Corrections and translations come in the language you know best. The app
          itself is in English.
        </Text>
        <Text variant="subhead" tone="secondary">
          {LANGUAGE_CODES.map((code, i) => (
            <Fragment key={code}>
              {i > 0 && " · "}
              <bdi lang={code} className="whitespace-nowrap">
                {LANGUAGES[code].own}
              </bdi>
            </Fragment>
          ))}
        </Text>
      </div>
      <LanguageWheel />
    </Section>
  );
}

/** Whether Plus can be bought. Until that's known, the page promises nothing. */
function useOnSale() {
  const { data: config } = useQuery(configQuery);
  return config?.payments.enabled ?? false;
}

function Prices() {
  const { data: session } = authClient.useSession();
  const account = session && !session.user.isAnonymous;
  const onSale = useOnSale();
  return (
    <Section id="prices" className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Text variant="title-1" as="h2">
          {onSale
            ? "A whole month for less than an hour with a tutor"
            : "Start free, and stay as long as you like"}
        </Text>
        <Text tone="secondary">
          {onSale
            ? "Start free. Pay for the months before the exam, the move, the new job."
            : "Plus is for the months before the exam, the move, the new job."}
        </Text>
      </div>
      <PlanCards
        soon={!onSale}
        action={(plan) => (
          <Button
            size="lg"
            className="w-full"
            variant={plan === "free" ? "tinted" : "filled"}
            asChild
          >
            <Link to={account ? "/app/billing" : "/sign-in"}>
              {plan !== "free" ? "Get Plus" : account ? "See your plan" : "Create an account"}
            </Link>
          </Button>
        )}
      />
    </Section>
  );
}

function Questions() {
  const questions = useOnSale() ? [...FAQ, CANCEL] : FAQ;
  return (
    <Section className="grid gap-8 md:grid-cols-[1fr_2fr] md:gap-16">
      <div className="flex flex-col gap-3">
        <Text variant="title-1" as="h2">
          Good to know
        </Text>
        <Text tone="secondary">
          Would a tutor, a tandem partner or ChatGPT suit you better? We've{" "}
          <Button variant="link" asChild>
            <Link to={articlePath("german-speaking-practice-compared")}>compared them</Link>
          </Button>
          , with sources.
        </Text>
      </div>
      <Accordion type="single" collapsible>
        {questions.map(({ q, a }) => (
          <AccordionItem key={q} value={q}>
            <AccordionTrigger>{q}</AccordionTrigger>
            <AccordionContent>
              <Text tone="secondary" className="max-w-prose">
                {a}
              </Text>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </Section>
  );
}

/** Whoever has read this far shouldn't have to scroll back up. */
function LastWord({ limited }: { limited: boolean }) {
  const { data: session } = authClient.useSession();
  const account = session && !session.user.isAnonymous;
  return (
    <Section className="flex flex-col items-start gap-5 pt-0 md:pt-0">
      <Text variant="title-1" as="h2">
        {FRONT_PAGE.question}
      </Text>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="lg" asChild>
          <a href="#talk">Say it here first</a>
        </Button>
        <Button size="lg" variant="plain" asChild>
          <Link to="/check">Check your level</Link>
        </Button>
      </div>
      {!account && !limited && <Text variant="subhead">{FRONT_PAGE.free}</Text>}
    </Section>
  );
}
