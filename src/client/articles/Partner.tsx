/** Changing the language at home. Useful without the app. */
import { Link } from "react-router";

import { Button, Text } from "@/design-system";
import { articlePath } from "@/shared/content/article-links.ts";

import { De, Fix, Lines, Point, Points, Section, ToGuide } from "./parts.tsx";

export function Partner() {
  return (
    <>
      <Text>
        The person who could help you most with your German is sitting next to you on the sofa, and
        you speak English to each other. Many couples start that way and never change it. It's hard
        to change because it isn't only about grammar: in the new language, one of you is slower,
        less funny and tired sooner. Here's a way that takes that seriously.
      </Text>

      <Section title="Start small, at a fixed time">
        <Text>
          “From now on we only speak German” rarely survives the first bad day. Choose one thing you
          do together anyway, such as dinner, the walk with the dog or cooking, and speak German
          then. When it's over, you're free to switch back.
        </Text>
        <Lines
          lines={[
            {
              de: "Wollen wir beim Abendessen Deutsch sprechen?",
              en: "Shall we speak German at dinner?",
            },
            {
              de: "Nur eine halbe Stunde. Danach reden wir wieder Englisch.",
              en: "Just half an hour. After that we'll speak English again.",
            },
            {
              de: "Wenn es wichtig wird, wechseln wir.",
              en: "If it gets important, we'll switch.",
            },
          ]}
        />
      </Section>

      <Section title="Agree on how you want to be corrected">
        <Text>
          This is where it usually goes wrong. You're telling a story, you get stopped at every
          article, and after the third time you've lost the story and the mood. So decide together
          beforehand:
        </Text>
        <Points>
          <Point>
            During the conversation, only help when you're stuck or can't be understood.
          </Point>
          <Point>Afterwards, one or two things. The ones that came up most often.</Point>
          <Point>
            Your partner doesn't have to explain the rule. “We just say it like that” is enough, and
            you can look up why.
          </Point>
        </Points>
        <Lines
          lines={[
            {
              de: "Verbessere mich bitte erst am Ende.",
              en: "Please don't correct me until the end.",
            },
            { de: "Lass mich kurz überlegen.", en: "Let me think for a second." },
            { de: "Sag es mir nicht, ich komme drauf.", en: "Don't tell me, I'll get it." },
            { de: "Wie würdest du das sagen?", en: "How would you say that?" },
          ]}
        />
      </Section>

      <Section title="Learn the German of your kitchen">
        <Text>
          Courses teach you to book a hotel. At home you need other sentences, and the same ones
          every day. That's good news: you get to repeat them without noticing.
        </Text>
        <Lines
          lines={[
            { de: "Was essen wir heute?", en: "What are we eating today?" },
            { de: "Wie war dein Tag?", en: "How was your day?" },
            { de: "Ich bin heute total kaputt.", en: "I'm completely worn out today." },
            { de: "Kannst du noch schnell Milch mitbringen?", en: "Can you pick up some milk?" },
            { de: "Ich habe heute keine Lust zu kochen.", en: "I don't feel like cooking today." },
            { de: "Du bist dran mit dem Müll.", en: "It's your turn to take out the rubbish." },
          ]}
        />
        <Text>One that nearly everybody who comes from English gets wrong at first:</Text>
        <Fix
          wrong="Ich bin kalt."
          right="Mir ist kalt."
          why="Ich bin kalt sounds as if you were a cold person. For how something feels to you, German says mir: Mir ist kalt, mir ist warm, mir ist langweilig."
        />
      </Section>

      <Section title="Have a sentence ready for an argument">
        <Text>
          Arguing in your second language isn't fair, because the other person always has the better
          words. Say so, and switch if you need to. That isn't giving up.
        </Text>
        <Lines
          lines={[
            {
              de: "Ich kann das auf Deutsch gerade nicht gut erklären.",
              en: "I can't explain that well in German right now.",
            },
            { de: "So habe ich das nicht gemeint.", en: "That's not how I meant it." },
            {
              de: "Können wir morgen noch mal darüber reden?",
              en: "Can we talk about it again tomorrow?",
            },
            {
              de: "Es tut mir leid. Du hast recht.",
              en: "I'm sorry. You're right.",
            },
          ]}
        />
      </Section>

      <Section title="Their parents, their friends">
        <Text>
          A table full of people who've known each other for twenty years is harder than any exam.
          Nobody waits, and everybody laughs before you've understood the joke. Don't try to follow
          everything. Talk to one person at a time, best of all while you're doing something, such
          as clearing the table.
        </Text>
        <Points>
          <Point>
            With your partner's parents, start with <De>Sie</De>, unless they offer <De>du</De> or
            your partner tells you otherwise.
          </Point>
          <Point>
            Prepare the three questions that always come: how you met, what you do for a living, and
            how you like it in Germany.
          </Point>
          <Point>
            Have a question of your own. <De>„Wie war Anna als Kind?“</De> (What was Anna like as a
            child?) keeps a whole table talking, and you can listen.
          </Point>
        </Points>
        <Text>
          And if they're kind and switch to English for you, here's how to{" "}
          <ToGuide slug="stay-in-german">stay in German</ToGuide>.
        </Text>
      </Section>

      <Section title="A plan for the first month">
        <Points ordered>
          <Point>Week one: one meal in German, no corrections at all.</Point>
          <Point>Week two: the same, plus one correction at the end.</Point>
          <Point>Week three: a second time in the day, for example the walk or the shopping.</Point>
          <Point>
            Week four: one evening out. Order, talk and pay in German, and ask each other what you'd
            like to do next month.
          </Point>
        </Points>
        <Text>Missed a day? Carry on tomorrow. There's nothing to make up for.</Text>
      </Section>

      <Section title="When you'd rather practise without your partner first">
        <Text>
          That's normal. It's easier to be bad at something when the person you love isn't watching.
          OpenSprech, the app we make, has scenes for exactly this: what to eat tonight, the dishes,
          a first date, a rainy holiday, coffee with your partner's mother. An AI plays the other
          person, so nobody's feelings are at stake. It doesn't replace the real conversation, but
          the sentences are there when you need them. More ways to practise by yourself are in{" "}
          <Button variant="link" asChild>
            <Link to={articlePath("practise-speaking-german-alone")}>
              how to practise speaking German alone
            </Link>
          </Button>
          .
        </Text>
      </Section>
    </>
  );
}
