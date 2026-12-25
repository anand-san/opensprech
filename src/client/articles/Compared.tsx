/**
 * Ways to practise speaking, ours among them. German law allows comparisons that
 * are true, relevant and can be checked. So every fact about somebody else's
 * product has its source next to it, read on the day in CHECKED. Read them all
 * again before you change that date.
 */
import type { ReactNode } from "react";

import { Text } from "@/design-system";
import { SOURCE_CODE } from "@/shared/app.ts";

import { CopyText } from "../components/CopyText.tsx";
import { De, Fix, Out, Point, Points, Section } from "./parts.tsx";

const CHECKED = "24 December 2026";

const PROMPT = `Let's do a role play in German. You work at the front desk of a doctor's practice in Germany, and I'm calling for an appointment. Use Sie, speak at level B1, and ask one question at a time. Make one thing go wrong. Don't correct me while we talk. When I say "Stopp", tell me in English which three mistakes matter most. Quote what I said and give me the right sentence for each.`;

const CHOICES: [want: string, take: string][] = [
  ["You want somebody to teach you and to hear your accent", "A tutor"],
  ["You want to meet people, and you'll help with your language in return", "A tandem partner"],
  ["You want to talk about anything at all, and you like setting things up yourself", "ChatGPT"],
  ["You're starting from zero and want a whole course", "Duolingo"],
  ["You want to be corrected while you're talking", "Langua or Praktika"],
  ["You have a call, an appointment or an exam in Germany coming up", "OpenSprech"],
];

export function Compared() {
  return (
    <>
      <Text className="rounded-card bg-surface p-5">
        <strong className="font-semibold">We make OpenSprech, one of the options here.</strong> So
        we say where the others are better, and every fact about them comes with its source. We read
        those pages on {CHECKED}. What we couldn't check isn't here. Nobody pays us for a link.
      </Text>

      <Section title="The short answer">
        <dl className="flex flex-col divide-y divide-separator border-y border-separator">
          {CHOICES.map(([want, take]) => (
            <div key={take} className="flex flex-col gap-0.5 py-3.5">
              <Text as="dt" tone="secondary">
                {want}
              </Text>
              <Text as="dd" variant="title-3">
                {take}
              </Text>
            </div>
          ))}
        </dl>
        <Text>
          That's our opinion. The reasons are below, and nothing stops you from using two.
        </Text>
      </Section>

      <Way
        title="A tutor"
        better="A person hears how you pronounce things, notices what you avoid saying, and explains it until you get it. Our app can't do that. If you can afford a lesson now and then, take it."
        mind="You pay for every lesson and need an appointment. If speaking makes you nervous, the first lessons may be hard."
      >
        <Point>
          On italki you pay per lesson, without a subscription. By its own account, community tutors
          usually charge $4 to $20 a lesson and professional teachers $10 to $40.{" "}
          <Out href="https://www.italki.com/en/blog/italki-price">italki on its prices</Out>
        </Point>
        <Point>
          On Preply you start with{" "}
          <Out href="https://preply.com/en/online/german-tutors">a trial lesson</Out>. After that,
          the smallest plan is four lessons every 28 days with your tutor.{" "}
          <Out href="https://help.preply.com/en/articles/4966680-how-does-my-preply-subscription-work">
            Preply on its plans
          </Out>
        </Point>
      </Way>

      <Way
        title="A tandem partner or a Sprachcafé"
        better="You talk to real people, about real life, for free. You also hear German as it's really spoken, and you might make a friend."
        mind="You have to find somebody you get on with, and half of the time belongs to their language. They know what sounds right, but not always why."
      >
        <Point>
          The Tandem app is free to join. You can write, send voice notes, or call with or without
          video, and there are tools for correcting each other.{" "}
          <Out href="https://tandem.net/">Tandem</Out>
        </Point>
        <Point>
          Tandem itself recommends sharing the time evenly between both languages.{" "}
          <Out href="https://tandem.net/pages/language-exchange">Tandem on language exchange</Out>
        </Point>
        <Point>
          In a <De>Sprachcafé</De>, a group meets to speak German. The ones at{" "}
          <Out href="https://www.berlin.de/vhs/volkshochschulen/mitte/kurse/deutsch/sprachcafe-1556885.php">
            vhs Berlin Mitte
          </Out>{" "}
          and in{" "}
          <Out href="https://www.stadt-koeln.de/artikel/63350/index.html">
            Cologne's city library
          </Out>{" "}
          are free, without signing up. Look for one in your town.
        </Point>
      </Way>

      <Way
        title="ChatGPT's voice mode"
        better="It talks about anything, switches to your language when you ask, and explains a rule on the spot. If you already use it, there's nothing new to learn."
        mind="It's a general assistant, so the lesson is up to you: you think of the situation, and you say how you want to be corrected."
      >
        <Point>
          Free accounts can use voice too, with a limit. You can interrupt it while it's speaking.{" "}
          <Out href="https://help.openai.com/en/articles/20001274-chatgpt-voice">
            OpenAI on ChatGPT Voice
          </Out>
        </Point>
        <Point>
          Afterwards there's a transcript in the chat. OpenAI says it may not match exactly what was
          said, so be careful when you have your mistakes corrected from it. (Same page.)
        </Point>
      </Way>
      <section className="-mt-4 flex flex-col gap-3">
        <Text variant="headline" as="h3">
          Something to start with
        </Text>
        <Text className="rounded-card bg-surface p-5">{PROMPT}</Text>
        <CopyText text={PROMPT} label="Copy the prompt" />
      </section>

      <Way
        title="Duolingo"
        better="It's a whole course that starts at the very beginning, with reading, listening and vocabulary around the speaking. OpenSprech doesn't have that. If you're at zero, start there or in a class."
        mind="The conversations are part of a paid plan."
      >
        <Point>
          The course can start from the very beginning and trains reading, writing, listening and
          speaking. The lessons themselves are free.{" "}
          <Out href="https://blog.duolingo.com/duolingo-101-how-to-learn-a-language-on-duolingo/">
            Duolingo on its courses
          </Out>
        </Point>
        <Point>
          In Video Call you talk to a character called Lily, also in German. She starts, you can
          talk about anything, and you can ask her to repeat something or slow down.{" "}
          <Out href="https://blog.duolingo.com/video-call/">Duolingo on Video Call</Out>
        </Point>
        <Point>
          Since 2025, there's feedback after a call, and captions for beginners.{" "}
          <Out href="https://blog.duolingo.com/product-highlights/">Duolingo's 2025 review</Out>
        </Point>
        <Point>
          It began in the most expensive plan. In 2026, Duolingo started moving it to the cheaper
          one, Super. Look in the app to see what applies to you.{" "}
          <Out href="https://www.tikr.com/blog/duolingo-cut-its-priciest-ai-feature-to-under-a-penny-a-call-heres-what-that-does-to-margins">
            TIKR, August 2026
          </Out>
        </Point>
      </Way>

      <Way
        title="Other speaking apps"
        better="They cover many languages and any topic you like, and they can correct you in the middle of a conversation. If that helps you, they suit you better than we do."
        mind="Not every speaking app teaches German, so check before you pay."
      >
        <Point>
          Langua has hands-free calls, role plays and a choice of how you're corrected, or not until
          the end. After at least six replies you can get a report on your mistakes.{" "}
          <Out href="https://support.languatalk.com/article/160-learn-how-to-use-langua-effectively-conversations-help-guide">
            Langua's guide
          </Out>{" "}
          It also makes flashcards from your conversations.{" "}
          <Out href="https://languatalk.com/ai-german-tutor">Langua for German</Out>
        </Point>
        <Point>
          Praktika has AI tutors who correct you as you speak, and role plays. German is one of 14
          languages. <Out href="https://praktika.ai/learn/german">Praktika for German</Out>
        </Point>
        <Point>
          Speak's list of languages for English speakers doesn't include German.{" "}
          <Out href="https://help.speak.com/en/articles/8880569-what-languages-can-i-learn-with-speak">
            Speak's languages
          </Out>
        </Point>
      </Way>

      <Section title="OpenSprech">
        <Text>
          We built it for one moment: you know the German, and then somebody asks you something and
          it's gone. So you practise situations from life in Germany, such as the landlord, the
          Bürgeramt or the speaking exam, and in each one something goes wrong. Nobody corrects you
          while you're talking. Afterwards you see up to three things to fix first, in your own
          sentences, like this:
        </Text>
        <Fix
          wrong="Ich brauche ein Termin für nächste Woche."
          right="Ich brauche einen Termin für nächste Woche."
          why="It's der Termin. What you need is in the accusative, so ein becomes einen."
        />
        <Text>They come back as cards and in drills until you say them right.</Text>
        <Text variant="headline" as="h3">
          What it doesn't do
        </Text>
        <Points>
          <Point>There's no real person. An AI plays everybody.</Point>
          <Point>It doesn't score your pronunciation.</Point>
          <Point>
            It isn't a course from zero, it ends at B2, and it leaves out the listening and reading
            parts of the exams.
          </Point>
          <Point>
            It can mishear you, and a correction can be wrong. Then you tap “I didn't say that”.
          </Point>
          <Point>
            It's only for German, it runs in the browser, and the app itself is in English.
          </Point>
        </Points>
        <Text>
          The first conversation is free and needs no account. With a free account you get seven
          conversations a week and 30 minutes of live calls a month. A paid plan, Plus, opens soon.
        </Text>
      </Section>

      <Section title="What we'd do">
        <Text>
          Practise alone or with an AI on normal days, because it's there at eleven at night and
          doesn't mind the tenth try. Then use what you've practised with a person once a week: a
          tutor, a tandem partner, a Sprachcafé or your neighbour. They're who you're learning it
          for.
        </Text>
        <Text variant="caption">
          The names of the products belong to their makers. We have no connection to them. Something
          out of date or wrong? <Out href={`${SOURCE_CODE}/issues`}>Tell us</Out>, and we'll correct
          it.
        </Text>
      </Section>
    </>
  );
}

/** One way to practise: what it's better at than we are, what to know, and what we checked. */
function Way({
  title,
  better,
  mind,
  children,
}: {
  title: string;
  better: string;
  mind: string;
  children: ReactNode;
}) {
  return (
    <Section title={title}>
      <dl className="flex flex-col gap-3">
        <div>
          <Text as="dt" variant="headline">
            Good at
          </Text>
          <Text as="dd">{better}</Text>
        </div>
        <div>
          <Text as="dt" variant="headline">
            Keep in mind
          </Text>
          <Text as="dd">{mind}</Text>
        </div>
      </dl>
      <Text variant="headline" as="h3">
        Checked on {CHECKED}
      </Text>
      <Points>{children}</Points>
    </Section>
  );
}
