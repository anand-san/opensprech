/** One conversation in the app, from the briefing to the next call. */
import type { ReactNode } from "react";

import { Card, cn, Text } from "@/design-system";

import { SentencePoster } from "../art/SentencePoster.tsx";
import { De, Fix, Point, Points, Section, Shot, ToGuide } from "./parts.tsx";

const Wrong = ({ children }: { children: ReactNode }) => (
  <span className="text-die-ink underline decoration-wavy decoration-from-font underline-offset-4">
    {children}
  </span>
);

/** What the app's own script says, so the pictures and the text tell the same story. */
const CALL: { they?: true; de: ReactNode; en: string }[] = [
  {
    they: true,
    de: "Hausverwaltung Berger, guten Tag. Was kann ich für Sie tun?",
    en: "Berger property management, hello. What can I do for you?",
  },
  {
    de: (
      <>
        Guten Tag, ich rufe an, weil meine Heizung <Wrong>ist kaputt</Wrong> seit drei{" "}
        <Wrong>Tage</Wrong>.
      </>
    ),
    en: "Hello, I'm calling because my heating has been broken for three days.",
  },
  {
    they: true,
    de: "Oh, das ist natürlich nicht schön. Passt es morgen zwischen acht und zwölf?",
    en: "Oh, that's not nice. Would tomorrow between eight and twelve work?",
  },
  {
    de: (
      <>
        Ich habe <Wrong>nicht</Wrong> Zeit am Morgen, aber am Nachmittag.
      </>
    ),
    en: "I don't have time in the morning, but I do in the afternoon.",
  },
  {
    they: true,
    de: "Gut, dann am Nachmittag. Auf Wiederhören!",
    en: "All right, the afternoon then. Goodbye!",
  },
];

export function HeatingCall() {
  return (
    <>
      <Text>
        It's December, your flat is at 16 degrees, and you have to phone the property management. In
        German. This is what it looks like to go through that call once before you make it.
      </Text>
      <Text className="rounded-card bg-surface p-5">
        <strong className="font-semibold">This is an example.</strong> The pictures show the app
        with a conversation we wrote. The caller isn't a real user, and the person on the other end
        is always played by an AI. We make OpenSprech.
      </Text>

      <Section title="Before the call">
        <Beside
          shot={
            <Shot
              name="briefing"
              alt="The page before the call: Katrin Neumann from the property management, what has happened, and the buttons Call and Type instead."
              caption="Nobody hears you until you tap Call."
            />
          }
        >
          <Text>
            First you read what has happened: the radiators in the bedroom and the living room are
            cold, the one in the bathroom still works. You work until five, so you need an
            appointment late in the day or on Saturday.
          </Text>
          <Text>
            Below that are words you might need, such as <De>der Heizkörper</De> (radiator) and{" "}
            <De>entlüften</De> (to bleed a radiator). And you choose whether Frau Neumann is
            patient, with short sentences, or talks the way people do at work.
          </Text>
          <Text>
            <strong className="font-semibold">Without the app:</strong> write down what's broken,
            since when, and when you're at home. Those are the three things they'll ask.
          </Text>
        </Beside>
      </Section>

      <Section title="On the phone">
        <Beside
          shot={
            <Shot
              name="call"
              alt="During the call: what Frau Neumann is saying in large letters, and above it what the caller said."
              caption="What she says is there to read along."
            />
          }
        >
          <Text>
            She picks up and says her line. Then it's your turn, and there's no hurry. If nothing
            comes to mind, a button gives you ideas. If you didn't catch something, ask, as you
            would on a real call.
          </Text>
          <Text>
            Nobody corrects you now. Our example caller makes three mistakes, and still gets an
            appointment. That's worth knowing before a real call.
          </Text>
        </Beside>
        <Card asChild className="gap-4 md:p-6">
          <figure>
            <Text as="figcaption" variant="caption">
              Example call. The mistakes are marked here, but not while you're talking.
            </Text>
            <dl className="flex flex-col gap-4">
              {CALL.map(({ they, de, en }) => (
                <div
                  key={en}
                  className={cn("flex flex-col gap-0.5", !they && "border-l-4 border-das pl-3")}
                >
                  <Text as="dt" variant="caption">
                    {they ? "Frau Neumann" : "The caller"}
                  </Text>
                  <Text as="dd" variant="title-3" lang="de">
                    {de}
                  </Text>
                  <Text as="dd" variant="subhead" tone="secondary">
                    {en}
                  </Text>
                </div>
              ))}
            </dl>
          </figure>
        </Card>
      </Section>

      <Section title="Right after">
        <Text>
          The review says whether you got what you called for, one thing that worked, and what to
          fix. It starts with three things at most, because fifteen are too many to remember. Each
          one is your own sentence, putting itself right:
        </Text>
        <Fix
          wrong="weil meine Heizung ist kaputt"
          right="weil meine Heizung kaputt ist"
          why="After weil, the verb goes to the end."
        />
        <Fix
          wrong="Ich habe nicht Zeit"
          right="Ich habe keine Zeit"
          why="A noun without an article is negated with kein."
        />
        <Fix
          wrong="seit drei Tage"
          right="seit drei Tagen"
          why="seit takes the dative, and the dative plural adds -n."
        />
        <Text>
          Did it hear something you never said? Tap “I didn't say that”, and the correction is gone.
          That happens, above all with noise around you.
        </Text>
        <Text>
          Then you say the sentence: first with the answer in front of you, then without looking. If
          you get it from memory at the first try, it becomes a poster.
        </Text>
        <SentencePoster text="Guten Tag, ich rufe an, weil meine Heizung seit drei Tagen kaputt ist." />
        <Text variant="caption">
          An example. The shapes are for the nouns: a blue circle for <De>der Tag</De>, a red square
          for <De>die Heizung</De>.
        </Text>
      </Section>

      <Section title="The next day">
        <Beside
          shot={
            <Shot
              name="card"
              alt="A card with the wrong sentence on it and the question: You said this. How is it right?"
              caption="Yesterday's sentence, with yesterday's mistakes."
            />
          }
        >
          <Text>
            The next day at the latest, the sentence is back. The card shows what you said, and you
            say how it should be. If you know it, it stays away for longer. If not, it comes back
            soon.
          </Text>
          <Text>
            <strong className="font-semibold">Without the app:</strong> write the wrong sentence on
            the front of a card and the right one on the back. Take it out tomorrow, in three days
            and in a week.
          </Text>
        </Beside>
        <Beside
          shot={
            <Shot
              name="next-call"
              alt="The page before the next call: They call you. Der Termin hat sich geändert."
              caption="This time, she calls you."
            />
          }
        >
          <Text>
            And the story goes on. In this one, two days have passed and the heating is still cold
            when Frau Neumann calls: the appointment has moved to a time when you're at work. She
            remembers what you agreed. You need a free account for that part, and you can take the
            call whenever you like.
          </Text>
        </Beside>
      </Section>

      <Section title="If your heating really is broken">
        <Points>
          <Point>
            Take the sentences from{" "}
            <ToGuide slug="heating">our guide to calling the landlord</ToGuide>. There's also a
            message to send afterwards.
          </Point>
          <Point>
            Say the first one out loud three times before you dial. Once you've started, the rest is
            easier.
          </Point>
          <Point>
            At the end, repeat the appointment: <De>„Also morgen Nachmittag. Um wie viel Uhr?“</De>{" "}
            (So tomorrow afternoon. At what time?) Our example caller forgot to ask.
          </Point>
        </Points>
      </Section>
    </>
  );
}

/** A picture next to what it shows. On a phone, below it. */
function Beside({ shot, children }: { shot: ReactNode; children: ReactNode }) {
  return (
    <div className="grid items-center gap-6 md:grid-cols-[1fr_14rem] md:gap-8">
      <div className="flex flex-col gap-4">{children}</div>
      {shot}
    </div>
  );
}
