import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useEffect, useRef } from "react";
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
  SecondCall,
} from "../features/landing-demo.tsx";
import { messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { configQuery } from "../lib/queries.ts";

export function LandingPage() {
  return (
    <PublicPage>
      <Hero />
      <TalkNow />
      <Remembered />
      <Letters />
      <Scenes />
      <Rehearse />
      <Exam />
      <Genders />
      <Languages />
      <Prices />
      <Questions />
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

function Hero() {
  return (
    <Section className="grid items-center gap-10 pt-8 md:grid-cols-[1.05fr_1fr] md:gap-16 md:pt-12">
      <div className="flex flex-col gap-6">
        <Text variant="display">Say it wrong here. Get it right out there.</Text>
        <Text variant="title-3" as="p" className="max-w-lg font-normal text-ink-secondary">
          Call the landlord, register at the Bürgeramt, practise for the exam: out loud, with an AI
          that has all the time in the world. Then see what to fix, and practise exactly that until
          you've got it.
        </Text>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" asChild>
            <a href="#talk">
              Choose a conversation
              <ArrowRight />
            </a>
          </Button>
          <Button size="lg" variant="tinted" tone="neutral" asChild>
            <Link to="/check">Check your level</Link>
          </Button>
        </div>
        <Text variant="subhead" tone="secondary">
          No account for the first one. The people are played by an AI.
        </Text>
      </div>
      <LiveDemo />
    </Section>
  );
}

/** No sign-up in the way: pick a person, start talking. */
function TalkNow() {
  const start = useGuestTalk();
  const message = useRef<HTMLDivElement>(null);
  // Much shorter than the three people it replaces: without this it's off the screen
  const turnedAway = start.isError && !!start.limit;
  useEffect(() => {
    if (turnedAway) message.current?.scrollIntoView({ block: "center" });
  }, [turnedAway]);
  if (start.limit) {
    return (
      <Section id="talk">
        <div ref={message} className="flex flex-col items-start gap-3" role="status">
          <Text variant="title-2">{start.limit}</Text>
          <Button asChild size="lg">
            <Link to="/sign-in">Sign in for free</Link>
          </Button>
        </div>
      </Section>
    );
  }
  return (
    <Section id="talk">
      <div className="flex flex-col gap-8">
        <div className="flex max-w-2xl flex-col gap-2">
          <Text variant="title-1" as="h2">
            Who do you want to talk to?
          </Text>
          <Text tone="secondary">
            Five minutes, with your voice or by typing. Your review comes right after.
          </Text>
        </div>
        {start.error && (
          <Alert tone="danger">
            <AlertDescription>{messageOf(start.error)}</AlertDescription>
          </Alert>
        )}
        <div className="grid gap-5 md:grid-cols-3">
          {DOORSTEP.map(({ sceneId, level, person, title, text }) => {
            const starting =
              start.isPending &&
              "sceneId" in start.variables &&
              start.variables.sceneId === sceneId;
            return (
              <button
                key={sceneId}
                type="button"
                disabled={start.isPending}
                aria-busy={starting}
                onClick={() => start.mutate({ sceneId })}
                className={cn(
                  "group grid grid-cols-[7rem_1fr] overflow-hidden rounded-card bg-surface text-left disabled:opacity-60 md:grid-cols-1",
                  starting && "animate-pulse disabled:opacity-100",
                  focusRing,
                  pressable,
                )}
              >
                <span
                  className="flex items-end overflow-hidden"
                  style={{ backgroundColor: stageOf(person).background }}
                >
                  <Portrait
                    person={person}
                    className="w-full origin-bottom transition-transform duration-500 ease-spring group-hover:scale-105"
                  />
                </span>
                <span className="flex flex-col gap-1 p-5">
                  <Text as="span" variant="caption">
                    {person.name}, {level}
                  </Text>
                  <Text as="span" variant="title-2" lang="de">
                    {title}
                  </Text>
                  <Text as="span" variant="subhead" tone="secondary">
                    {text}
                  </Text>
                  <Text
                    as="span"
                    variant="headline"
                    tone="accent"
                    className="mt-2 flex items-center gap-1.5"
                  >
                    {starting ? "One moment" : "Start talking"}
                    <ArrowRight aria-hidden className="size-4" />
                  </Text>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Section>
  );
}

/** The second call, a few days later. */
function Remembered() {
  return (
    <Section className="flex flex-col gap-8 md:gap-12">
      <div className="grid gap-4 md:grid-cols-2 md:items-end md:gap-16">
        <Text variant="title-1" as="h2">
          Two days later, she calls back
        </Text>
        <Text tone="secondary">
          More than twenty stories go on. The person remembers what you said, and what happens next
          depends on how you did. Got your appointment? It moves. Hung up too early? They have
          questions.
        </Text>
      </div>
      <SecondCall />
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
  "stamp tooth key phone bread train parcel bike pill calendar house shirt ticket coin scissors bulb".split(
    " ",
  );

function Scenes() {
  return (
    <div className="overflow-hidden py-10 md:py-16">
      <Section className="py-0 pb-8 md:py-0 md:pb-12">
        <div className="grid gap-4 md:grid-cols-2 md:items-end md:gap-16">
          <Text variant="title-1" as="h2">
            95 scenes from life in Germany, and in every one something goes wrong
          </Text>
          <Text tone="secondary">
            The machine eats your bottles. The doctor has no appointments. You order in German, and
            they answer in English. That's when textbook sentences run out, so that's what you
            practise.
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

function Rehearse() {
  return (
    <div className="surface-accent bg-surface text-ink">
      <Section className="grid gap-10 md:grid-cols-2 md:gap-16">
        <div className="flex flex-col gap-4">
          <Text variant="title-1" as="h2">
            Appointment on Thursday? Have it on Wednesday first.
          </Text>
          <Text>
            Describe the conversation you're dreading, in any language. OpenSprech builds it, with
            the person you'll meet and the thing that might go wrong. Go through it until it's
            boring.
          </Text>
        </div>
        <ul className="flex flex-col justify-center divide-y divide-separator border-y border-separator">
          {[
            "I have to tell my boss that I'm pregnant.",
            "My deposit hasn't come back for six months.",
            "Parent-teacher evening. My son doesn't talk in class.",
            "The Ausländerbehörde wants to see me and I don't know why.",
          ].map((line) => (
            <li key={line} className="py-4">
              <Text variant="title-3" as="p" className="font-normal">
                {line}
              </Text>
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
          Example: speaking, B1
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
          Every noun in OpenSprech wears its shape and color, on every card, in every word you look
          up. After a while you don't remember the rule, you remember the picture. Try it.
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
          You speak German. Corrections and translations come in one of sixteen languages. The
          buttons are in English.
        </Text>
      </div>
      <LanguageWheel />
    </Section>
  );
}

function Prices() {
  const { data: session } = authClient.useSession();
  const account = session && !session.user.isAnonymous;
  const { data: config } = useQuery(configQuery);
  // Until it's known, the button is there: it's right wherever payments are on
  const onSale = config?.payments.enabled ?? true;
  return (
    <Section id="prices" className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Text variant="title-1" as="h2">
          A whole month for less than an hour with a tutor
        </Text>
        <Text tone="secondary">
          Start free. Pay for the months before the exam, the move, the new job.
        </Text>
      </div>
      <PlanCards
        action={(plan) =>
          plan !== "free" && !onSale ? (
            <Text variant="headline">
              Plus opens soon. Everything on the free plan works today.
            </Text>
          ) : (
            <Button
              size="lg"
              className="w-full"
              variant={plan === "free" ? "tinted" : "filled"}
              asChild
            >
              <Link to={account ? "/app/billing" : "/sign-in"}>
                {plan === "free" ? "Create an account" : "Get Plus"}
              </Link>
            </Button>
          )
        }
      />
    </Section>
  );
}

const FAQ: { q: string; a: string }[] = [
  {
    q: "Am I talking to a real person?",
    a: "No. The people are played by an AI. On a live call they have a natural German voice, hear you while you talk and let you interrupt. That's the point: nobody is waiting, nobody judges, and you can say the same wrong sentence ten times.",
  },
  {
    q: "Why not just talk to ChatGPT?",
    a: "For a chat it's good. But it's polite, it never runs out of bread rolls, and tomorrow it has forgotten your mistakes. Here something goes wrong on purpose, as it does in Germany, and the person who calls back remembers what you said. Afterwards you get a few corrections, each one quoting what you said, and they come back as cards, as drills and in later conversations.",
  },
  {
    q: "What happens to my voice?",
    a: "It's turned into text while you talk. We don't keep any recordings. The text of your conversations stays in your account until you delete it.",
  },
  {
    q: "I freeze when I have to speak. Is this for me?",
    a: "Yes. Set people to patient and they use short sentences and wait. There's a button for ideas when nothing comes to mind, and one to hear it again, slower. You can also type.",
  },
  {
    q: "Do you score my pronunciation?",
    a: "No. We can't do that honestly yet, so we don't pretend to. What you say is turned into words, and it's the words and sentences that get corrected.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes, in the browser, there's nothing to install. It asks for your microphone when you start. On a train or in an office you can type instead.",
  },
  {
    q: "How good are the exam scores?",
    a: "They're estimates. An AI grades your task with the exam's criteria, and you see a range, never a single number. OpenSprech has no connection to the Goethe-Institut, telc or BAMF.",
  },
  {
    q: "Which level do I need?",
    a: "From the first weeks, A1, up to B2. The level check takes two minutes and needs no account.",
  },
  {
    q: "What's free?",
    a: "Without an account you can try one conversation, one letter, one exam task and all the drills. With a free account you get three conversations every week, 30 minutes a month as live calls, two letters and five exam tasks a month, and every drill and card without a limit.",
  },
  {
    q: "Can I cancel?",
    a: "Any time, in two clicks. You keep Plus until the end of the time you paid for, and everything you've collected stays yours on the free plan. You can also export all of it.",
  },
];

function Questions() {
  return (
    <Section className="grid gap-8 md:grid-cols-[1fr_2fr] md:gap-16">
      <Text variant="title-1" as="h2">
        Good to know
      </Text>
      <Accordion type="single" collapsible>
        {FAQ.map(({ q, a }) => (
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
