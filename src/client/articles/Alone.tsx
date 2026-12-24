/** How to practise speaking with nobody there. Useful without the app. */
import { Link } from "react-router";

import { Button, Text } from "@/design-system";
import { articlePath } from "@/shared/content/article-links.ts";

import { SentencePoster } from "../art/SentencePoster.tsx";
import { De, Fix, Lines, Out, Point, Points, Section, ToGuide } from "./parts.tsx";

export function Alone() {
  return (
    <>
      <Text>
        You can get better at speaking German without a partner, as long as you do two things:
        really say it out loud, and find out what was wrong. Reading silently does neither. Here are
        five ways that need a phone at most.
      </Text>

      <Section title="1. Tell the same story three times">
        <Text>
          Pick a question and answer it out loud for four minutes. Then tell the same thing again in
          three minutes, and once more in two. If four minutes feel endless, start with two, then 90
          seconds, then one minute.
        </Text>
        <Lines
          lines={[
            { de: "Was hast du gestern gemacht?", en: "What did you do yesterday?" },
            { de: "Wie kommst du zur Arbeit?", en: "How do you get to work?" },
            {
              de: "Was gefällt dir an deiner Wohnung, und was nicht?",
              en: "What do you like about your flat, and what don't you?",
            },
            {
              de: "Was würdest du in deiner Stadt ändern?",
              en: "What would you change in your town?",
            },
          ]}
        />
        <Text>
          Teachers call this 4/3/2. In{" "}
          <Out href="https://discovery.ucl.ac.uk/10156231/1/OASIS_Summary_Tran_and_Saito_2021.pdf">
            a small study with 36 students learning English
          </Out>
          , people who did it spoke more fluently afterwards, but not more correctly. The group that
          also had its mistakes explained after the first round got some of those right too. So look
          up what you were missing after round one, not at the end.
        </Text>
      </Section>

      <Section title="2. Rehearse the conversation you'll really have">
        <Text>
          What do you have to say in German this week? Write down three things the other person will
          probably ask, then answer them out loud. For a doctor's appointment, that could be:
        </Text>
        <Lines
          lines={[
            { de: "Waren Sie schon mal bei uns?", en: "Have you been to us before?" },
            { de: "Was für Beschwerden haben Sie?", en: "What symptoms do you have?" },
            { de: "Passt Ihnen Donnerstag um neun?", en: "Does Thursday at nine suit you?" },
          ]}
        />
        <Text>
          Then make it go wrong. Thursday doesn't work, or you didn't catch the time. That's where
          sentences you've learned by heart stop helping. We've collected what people ask{" "}
          <ToGuide slug="doctor">at the doctor's</ToGuide>,{" "}
          <ToGuide slug="anmeldung">at the Bürgeramt</ToGuide> and{" "}
          <ToGuide slug="job-interview">in a job interview</ToGuide>.
        </Text>
      </Section>

      <Section title="3. Dictate to your phone">
        <Text>
          Add German to your phone's keyboards, open a note and tap the microphone on the keyboard.
          Talk, then read what arrived. You see your own sentences, which makes mistakes much easier
          to spot than when you only hear them.
        </Text>
        <Text>
          Don't use it as a pronunciation test. It gets words wrong for native speakers too, and it
          sometimes tidies up a wrong ending. But if the same word goes wrong three times, listen to
          how it's said and try again.
        </Text>
      </Section>

      <Section title="4. Get three sentences corrected, then say them again">
        <Text>
          This is what's missing when you practise alone: nobody tells you. Take three sentences
          from your note that you weren't sure about and show them to somebody, for example your
          teacher, a colleague or an AI. An AI can be wrong, so ask for the rule as well and look it
          up if it sounds odd.
        </Text>
        <Fix
          wrong="Gestern ich habe meine Schwester angerufen."
          right="Gestern habe ich meine Schwester angerufen."
          why="The verb comes second. When the sentence starts with gestern, ich moves behind habe."
        />
        <Text>
          Reading the right sentence isn't enough. Say it, look away, and say it again. Then do it
          once more tomorrow. When it comes without looking, write it big and hang it on the fridge.
          In OpenSprech, that looks like this:
        </Text>
        <SentencePoster text="Gestern habe ich meine Schwester angerufen." />
        <Text variant="caption">
          An example. The red square stands for die: it's <De>die Schwester</De>.
        </Text>
      </Section>

      <Section title="5. Learn the sentences that save you">
        <Text>
          A wrong ending rarely stops a conversation. A missing word can. Learn these until you can
          say them half asleep:
        </Text>
        <Lines
          lines={[
            {
              de: "Einen Moment, mir fällt das Wort nicht ein.",
              en: "One moment, I can't think of the word.",
            },
            {
              de: "Ich meine das Ding, mit dem man Flaschen öffnet.",
              en: "I mean the thing you open bottles with.",
            },
            {
              de: "Können Sie das bitte noch einmal sagen?",
              en: "Could you say that again, please?",
            },
            { de: "Ich fange noch mal von vorne an.", en: "Let me start again." },
          ]}
        />
        <Text>
          And when they switch to English, <ToGuide slug="stay-in-german">stay in German</ToGuide>.
        </Text>
      </Section>

      <Section title="Fifteen minutes, three times a week">
        <Points ordered>
          <Point>Five minutes: answer one question, three times, faster each time.</Point>
          <Point>Five minutes: rehearse something you have to say this week. Dictate it.</Point>
          <Point>
            Five minutes: correct three sentences and say them again without looking. Start with the
            three from last time.
          </Point>
        </Points>
      </Section>

      <Section title="What you can't learn alone">
        <Text>
          Other people interrupt, mumble, speak dialect and change the subject. At some point you
          need them. It doesn't have to cost anything: many libraries and adult education centres
          (Volkshochschulen) run a <De>Sprachcafé</De>, where people meet to speak German. Search
          for that word and your town. Two examples, checked on 24 December 2026: the{" "}
          <Out href="https://www.berlin.de/vhs/volkshochschulen/mitte/kurse/deutsch/sprachcafe-1556885.php">
            Sprachcafé of the vhs Berlin Mitte
          </Out>{" "}
          and the conversation groups in{" "}
          <Out href="https://www.stadt-koeln.de/artikel/63350/index.html">
            Cologne's city library
          </Out>{" "}
          are free, and you can go without signing up.
        </Text>
        <Text>
          We make OpenSprech for the step in between. An AI plays the other person, something goes
          wrong, and afterwards you see what to fix. How that compares with a tutor, a tandem
          partner or ChatGPT is{" "}
          <Button variant="link" asChild>
            <Link to={articlePath("german-speaking-practice-compared")}>in this comparison</Link>
          </Button>
          .
        </Text>
      </Section>
    </>
  );
}
