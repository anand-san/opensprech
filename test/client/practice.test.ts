import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vite-plus/test";

import { MOTIF_NAMES } from "@/client/art/ScenePoster.tsx";
import { nextCards, whenText } from "@/client/lib/dates.ts";
import { ReviewPage } from "@/client/routes/ReviewPage.tsx";
import { SpeakPage } from "@/client/routes/SpeakPage.tsx";
import { DOORSTEP } from "@/shared/content/doorstep.ts";
import { LetterPage } from "@/client/routes/LetterPage.tsx";
import { api } from "@/client/lib/api.ts";
import { nextReview } from "@/client/routes/CardsPage.tsx";
import { ExamPage } from "@/client/routes/ExamPage.tsx";
import { ExamResult } from "@/client/features/ExamResult.tsx";
import { saveSprint } from "@/client/routes/SprintPage.tsx";
import type { Today } from "@/shared/api.ts";
import { currentStep } from "@/client/features/learning-plan.tsx";
import { replyTo } from "@/client/features/plan-review.tsx";
import { leadOf, TodayPage } from "@/client/routes/TodayPage.tsx";
import { TrainPage } from "@/client/routes/TrainPage.tsx";
import type { Card } from "@/shared/api.ts";
import { EXAMS } from "@/shared/content/exams.ts";
import { NOUNS } from "@/shared/german/nouns.ts";

vi.mock("@/client/routes/AppLayout.tsx", () => ({}));
vi.mock("@/client/routes/WelcomePage.tsx", () => ({
  LEVEL_TEXT: { A1: {}, A2: {}, B1: {}, B2: {} },
}));

function render(client: QueryClient, page: () => React.ReactNode) {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, {}, createElement(page)),
    ),
  );
}

it("doesn't call a writing mistake a speaking mistake or ask for a saved result", () => {
  const client = new QueryClient();
  const today = {
    day: "2026-12-23",
    week: [],
    letters: [],
    appointments: [],
    name: "",
    cards: { due: 0, total: 0 },
    drill: { topic: "negation", reason: "mistakes", mistakes: 1 },
    profile: { examId: "telc-b1", examDate: "2026-12-22" },
    allowance: { talk: { limit: 3, used: 1 }, exam: { limit: 2, used: 0, per: "month" } },
    scene: { id: "scene", mode: "in-person", level: "A2" },
  };
  client.setQueryData(["today"], today);
  const home = render(client, TodayPage);
  expect(home).toContain("Enter your result");
  expect(home).toContain("You made one mistake here.");
  expect(render(client, TrainPage)).toContain("From your mistakes");
  client.setQueryData(["today"], { ...today, examRecorded: true });
  expect(render(client, TodayPage)).not.toContain("Enter your result");
});

it("leads with what's the learner's own", () => {
  const plain = {
    day: "2026-12-23",
    week: [{ day: "2026-12-23", counts: {} }],
    openTalk: null,
    next: null,
    appointments: [],
    examPart: "planen",
    cards: { due: 0 },
    profile: { examId: null, examDate: null },
    allowance: {
      talk: { limit: 3, used: 1, per: "week" },
      exam: { limit: 2, used: 0, per: "month" },
    },
  };
  const lead = (change: object) => leadOf({ ...plain, ...change } as unknown as Today);
  const exam = { profile: { examId: "goethe-b1", examDate: "2027-02-03" } };
  expect(lead({})).toBe("scene");
  expect(lead(exam)).toBe("exam");
  expect(lead({ profile: { examId: "goethe-b1", examDate: null } })).toBe("exam");
  // Too far away, over, used up, or done for today
  expect(lead({ profile: { examId: "goethe-b1", examDate: "2027-05-01" } })).toBe("scene");
  expect(lead({ profile: { examId: "goethe-b1", examDate: "2026-12-20" } })).toBe("scene");
  expect(lead({ ...exam, allowance: { ...plain.allowance, exam: { limit: 2, used: 2 } } })).toBe(
    "scene",
  );
  expect(lead({ ...exam, week: [{ day: "2026-12-23", counts: { exam: 1 } }] })).toBe("scene");
  expect(lead({ ...exam, next: {} })).toBe("next");
  expect(lead({ ...exam, next: {}, openTalk: {} })).toBe("open");
  const full = {
    ...exam,
    allowance: {
      ...plain.allowance,
      talk: { per: "week", used: 3, limit: 3, nextWeek: "2026-12-28" },
    },
    next: {},
    cards: { due: 2 },
  };
  expect(lead(full)).toBe("cards");
  expect(lead({ ...full, cards: { due: 0 } })).toBe("drill");
  expect(lead({ ...full, openTalk: {} })).toBe("open");

  // Their real appointment comes before everything, the day before and on the day
  const on = (day: string, change: object = {}) => ({
    ...full,
    openTalk: {},
    appointments: [{ day, time: null, over: false, ...change }],
  });
  expect(lead(on("2026-12-23"))).toBe("appointment");
  expect(lead(on("2026-12-24"))).toBe("appointment");
  expect(lead(on("2026-12-25"))).toBe("open");
  expect(lead(on("2026-12-23", { time: "09:00", over: true }))).toBe("open");
  expect(lead(on("2026-12-22", { over: true }))).toBe("open");
});

describe("Today with a learning plan", () => {
  const step = (slot: string, change: object = {}) => ({
    slot,
    kind: "scene",
    done: false,
    talkId: null,
    title: `Titel ${slot}`,
    summary: `Summary ${slot}`,
    why: `Why ${slot}`,
    level: "A2",
    mode: "in-person",
    motif: "key",
    sceneId: slot,
    ...change,
  });
  const own = { kind: "own", title: null, summary: null, level: null, mode: null };
  const exam = { kind: "exam", examId: "goethe-b1", partId: "planen", summary: "Goethe" };
  const plan = {
    need: "home",
    ease: "fine",
    round: 1,
    realDay: null,
    level: "A2",
    askHow: true,
    over: false,
    focus: { topic: "modal", why: "need", mistakes: 0 },
    steps: [step("first", { done: true, talkId: "t1" }), step("second", own), step("third")],
  };
  const day = "2026-12-23";
  const today = {
    day,
    week: [{ day, counts: { talk: 1 } }],
    activeDays: 1,
    letters: [],
    appointments: [],
    openTalk: null,
    next: null,
    mistake: null,
    examPart: null,
    name: "",
    guest: false,
    cards: { due: 0, total: 3, nextDueAt: null },
    drill: { topic: "modal", reason: "plan", mistakes: 0 },
    profile: { goal: "life", level: "A2", examId: null, examDate: null, pace: "patient" },
    allowance: {
      talk: { limit: 7, used: 1, per: "week", nextWeek: "2026-12-28" },
      exam: { limit: 2, used: 0, per: "month" },
    },
    scene: { id: "scene", mode: "in-person", level: "A2", title: "Szene des Tages" },
    learningPlan: plan,
  };
  const talkedOut = { ...today.allowance, talk: { ...today.allowance.talk, used: 7 } };
  const examsOut = { ...today.allowance, exam: { limit: 2, used: 2, per: "month" } };
  const withPlan = (change: object, more: object = {}) =>
    ({ ...today, ...more, learningPlan: { ...plan, ...change } }) as unknown as Today;
  const page = (data: Today) => {
    const client = new QueryClient();
    client.setQueryData(["today"], data);
    return render(client, TodayPage);
  };

  it("leads with the plan, after what has a date or is still open", () => {
    expect(leadOf(withPlan({}))).toBe("plan");
    expect(leadOf(withPlan({}, { next: {} }))).toBe("plan");
    expect(leadOf(withPlan({}, { openTalk: {} }))).toBe("open");
    const appointments = [{ day, time: null, over: false }];
    expect(leadOf(withPlan({}, { appointments }))).toBe("appointment");
    const done = plan.steps.map((s) => ({ ...s, done: true }));
    expect(leadOf(withPlan({ over: true, steps: done }))).toBe("round");
  });

  it("waits with the plan when no conversation is left", () => {
    expect(leadOf(withPlan({}, { allowance: talkedOut }))).toBe("drill");
    const done = plan.steps.map((s) => ({ ...s, done: true }));
    const cards = { due: 2, total: 3 };
    const finished = { over: true, steps: done };
    expect(leadOf(withPlan(finished, { allowance: talkedOut, cards }))).toBe("cards");
    // A rehearsal that's set up has been counted already
    const steps = [step("first", { ...own, talkId: "t2" }), step("second"), step("third")];
    expect(leadOf(withPlan({ steps }, { allowance: talkedOut }))).toBe("plan");
    // And guests are a tap away from an account
    expect(leadOf(withPlan({}, { allowance: talkedOut, guest: true }))).toBe("plan");
  });

  it("goes on with what can start: exam parts and conversations count apart", () => {
    const steps = [step("first", exam), step("second"), step("third", exam)];
    expect(currentStep(withPlan({ steps }))?.slot).toBe("first");
    expect(currentStep(withPlan({ steps }, { allowance: examsOut }))?.slot).toBe("second");
    expect(currentStep(withPlan({ steps }, { allowance: talkedOut }))?.slot).toBe("first");
    // Only exam parts are left, and no exam task: a conversation can take its place
    const parts = [step("first", { done: true }), step("second", exam), step("third", exam)];
    const stuck = withPlan({ steps: parts }, { allowance: examsOut });
    expect(currentStep(stuck)?.slot).toBe("second");
    expect(page(stuck)).toContain("Take a conversation instead");
  });

  it("says everything once", () => {
    const html = page(withPlan({}));
    expect(html).toContain("Next in your learning plan: 2 of 3");
    expect(html).toContain("Describe it");
    expect(html).toContain("Nothing coming up");
    expect(html).toContain('href="/app/talk/t1"');
    expect(html).toContain("In between:");
    for (const gone of [
      "Szene des Tages",
      "You&#x27;ll need it for your learning plan.",
      "What do you have to say in German this week?",
      "picked for you",
    ]) {
      expect(html).not.toContain(gone);
    }
    // "A bit of everything" doesn't know what their week looks like
    expect(page(withPlan({ need: "any" }))).toContain(
      "What do you have to say in German this week?",
    );
  });

  it("welcomes people back without counting the days", () => {
    const week = [{ day, counts: {} }];
    expect(page(withPlan({}, { week }))).toContain(
      "Good to see you again. This is where you were.",
    );
    expect(page(withPlan({}, { week, activeDays: 0 }))).toContain("2 of 3");
  });

  it("counts the days to the exam, and stops when it's over", () => {
    const steps = [step("first", exam), step("second"), step("third", exam)];
    const at = (examDate: string | null) => ({
      profile: { ...today.profile, goal: "exam", examId: "goethe-b1", examDate },
    });
    const label = (date: string | null) => page(withPlan({ need: "exam", steps }, at(date)));
    expect(label("2027-02-10")).toContain("Goethe-Zertifikat B1 in 49 days: 1 of 3");
    expect(label("2026-12-24")).toContain("Goethe-Zertifikat B1 in 1 day: 1 of 3");
    expect(label(null)).toContain("Goethe-Zertifikat B1: 1 of 3");
    expect(label("2027-02-10")).not.toContain("until your");
    const after = page(withPlan({ need: "exam", steps, over: true }, at("2026-12-20")));
    expect(after).toContain("Your exam is behind you");
    expect(after).toContain("How did it go?");
    expect(after).not.toContain("Plan the next three");
  });

  it("plans the next three from what went wrong", () => {
    const steps = plan.steps.map((s) => ({ ...s, done: true, talkId: s.slot }));
    const over = { over: true, steps };
    expect(page(withPlan(over))).toContain("Shall we pick the next three?");
    const drill = { topic: "modal", reason: "mistakes", mistakes: 2 };
    expect(page(withPlan(over, { drill }))).toContain("still goes wrong now and then.");
  });

  it("offers a plan to everybody without one, and changes nothing else for them", () => {
    const html = page({ ...today, learningPlan: null } as unknown as Today);
    expect(html).toContain("Three conversations, picked for you");
    expect(html).toContain("Go on from your last conversation.");
    expect(html).toContain("Szene des Tages");
    expect(html).toContain("What do you have to say in German this week?");
    const fresh = { ...today, learningPlan: null, week: [{ day, counts: {} }] };
    expect(page(fresh as unknown as Today)).toContain("Say what&#x27;s coming up.");
  });
});

it("says when it is the way people do", () => {
  const when = (day: string, time: string | null = null) => whenText("2026-12-23", { day, time });
  expect(when("2026-12-24", "10:30")).toBe("Tomorrow, 10:30");
  expect(when("2026-12-23", "09:05")).toBe("Today, 9:05");
  expect(when("2026-12-23", "00:15")).toBe("Today, 0:15");
  expect(when("2026-12-22")).toBe("Yesterday");
  expect(when("2026-12-29", "14:00")).toBe("Tuesday, 14:00");
  // From a week away on, a weekday alone could be any
  expect(when("2026-12-30")).toBe("Wednesday 30 December");
  expect(when("2026-12-18")).toBe("Friday 18 December");
});

it("pairs every picture description with an existing motif", () => {
  for (const exam of EXAMS) {
    for (const part of exam.parts) {
      for (const prompt of part.prompts) {
        if (part.id === "bild" || prompt.motif) {
          expect(prompt.task).toMatch(/^Auf dem Bild /);
          expect(MOTIF_NAMES).toContain(prompt.motif);
        }
      }
    }
  }
});

it("shows the rule and range for each task without predicting a pass", () => {
  for (const exam of EXAMS) {
    for (const part of exam.parts) {
      const html = renderToStaticMarkup(
        createElement(ExamResult, {
          feedback: {
            examId: exam.id,
            partId: part.id,
            promptId: part.prompts[0]!.id,
            low: 67,
            high: 83,
            percent: 75,
            bands: { task: "B", interaction: "B", vocabulary: "B", grammar: "B" },
            notes: { task: "", interaction: "", vocabulary: "", grammar: "" },
            priority: "Give an example.",
          },
        }),
      );
      expect(html).toContain("67–83%");
      expect(html).toContain(exam.rule);
      expect(html).not.toContain("would pass");
      expect(html.includes("Pronunciation counts")).toBe(part.skill === "speaking");
    }
  }
});

it("asks about the DTZ level instead of a pass", () => {
  const client = new QueryClient();
  client.setQueryData(["today"], {
    day: "2026-12-23",
    profile: { examId: "dtz", examDate: "2026-12-22" },
    allowance: { exam: { limit: 2, used: 0 } },
  });
  expect(render(client, ExamPage)).not.toContain("Not known yet");
  client.setQueryData(["exams"], { readiness: {}, attempts: [], outcomes: {} });
  const html = render(client, ExamPage);
  expect(html).toContain("Did you reach B1 overall?");
  expect(html).not.toContain("Did you pass?");
  client.setQueryData(["exams"], {
    readiness: {},
    attempts: [],
    outcomes: { dtz: { passed: false } },
  });
  expect(render(client, ExamPage)).toContain("Your DTZ result was below B1.");
});

it("shows the latest score range on each exam part", () => {
  const client = new QueryClient();
  client.setQueryData(["today"], {
    day: "2026-12-23",
    profile: { examId: "telc-b1", examDate: null },
    allowance: { exam: { limit: 2, used: 0 } },
  });
  client.setQueryData(["exams"], {
    readiness: {
      "telc-b1": [
        {
          skill: "speaking",
          score: { percent: 0, low: 0, high: 0 },
          tried: 3,
          parts: 3,
          verdict: "not-yet",
        },
      ],
    },
    outcomes: {},
    attempts: [
      {
        examId: "telc-b1",
        partId: "brief",
        id: "a",
        createdAt: "2026-12-22",
        feedback: { low: 67, high: 83, percent: 75 },
      },
      {
        examId: "telc-b1",
        partId: "brief",
        id: "b",
        createdAt: "2026-12-20",
        feedback: { low: 0, high: 0, percent: 0 },
      },
    ],
  });
  const html = render(client, ExamPage);
  expect(html.match(/67–83%/g)).toHaveLength(2);
  expect(html).not.toContain("75%");
  expect(html).toContain("Between 0 and 0 percent");
});

it.each([true, false, undefined])(
  "only praises a checked conversation when checkFailed is %s",
  (checkFailed) => {
    const client = new QueryClient();
    const summary = {
      id: "1",
      status: "done",
      startedAt: "2026-12-23",
      title: "Test",
      motif: "chat",
      corrections: 0,
      checkFailed,
    };
    client.setQueryData(["talks"], { talks: [summary] });
    client.setQueryData(["talks", ""], {
      ...summary,
      person: DOORSTEP[0]!.person,
      briefing: { title: "Test" },
      metrics: { thinking: null, pace: null },
      words: [],
      turns: [],
      review: {
        summary: "You got an appointment.",
        checkFailed,
        corrections: [],
        wentWell: [],
        native: [],
        words: [],
        outcome: "reached",
      },
    });
    const review = render(client, ReviewPage);
    expect(review).toContain("You got an appointment.");
    for (const html of [review, render(client, SpeakPage)]) {
      expect(html.includes("check your German this time")).toBe(checkFailed === true);
      expect(html.toLowerCase().includes("nothing to fix")).toBe(checkFailed === false);
    }
  },
);

it("uses the browser's calendar across midnight and year end", () => {
  const now = new Date(2026, 11, 31, 15);
  const local = (day: number, hour: number, minute = 0) =>
    new Date(2026, 11, day, hour, minute).toISOString();
  expect(nextCards(local(31, 18, 30), now)).toBe("Next ones today at 18:30");
  expect(nextCards(local(32, 9), now)).toBe("Next ones tomorrow");
  expect(nextCards(local(33, 12), now)).toBe("Next ones on Saturday");
  expect(nextCards(local(39, 12), now)).toBe("Next ones on 8 Jan");
});

it("shows each action date and distinguishes counted dates from older printed ones", () => {
  const client = new QueryClient();
  const letter = (deadline: string, deadlineSource?: string) => {
    client.setQueryData(["letters", ""], {
      deadline,
      text: "Guten Tag",
      analysis: {
        deadlineSource,
        facts: [],
        passages: [],
        words: [],
        actions: [
          { what: "Reply", by: "2020-01-02" },
          { what: "Pay", by: "2020-01-12" },
          { what: "Call", by: null },
        ],
      },
    });
    return render(client, LetterPage);
  };
  const old = letter("2020-01-01");
  expect(old).toContain("By 2 January 2020");
  expect(old).toContain("By 12 January 2020");
  expect(old).toContain("This date has passed. Contact them today and ask what you can still do.");
  const past = letter("2020-01-01", "counted");
  expect(past).toContain("If it reached you later, you may still have time. Contact them today.");
  expect(past).not.toContain("This date has passed.");
  expect(letter("2099-01-01", "counted")).toContain(
    "If it reached you later, you may have a few days more.",
  );
});

const card = { id: "1", kind: "word", front: "der Termin" } as Card;

it("only grades once and stops after two practice returns", async () => {
  const save = vi.spyOn(api, "reviewCard").mockResolvedValue({ card });
  let queue = [{ card, practice: 0 }];
  for (const practice of [1, 2]) {
    queue = await nextReview(queue, "again");
    expect(queue).toEqual([{ card, practice }]);
  }
  expect(await nextReview(queue, "again")).toEqual([]);
  expect(save).toHaveBeenCalledExactlyOnceWith(card.id, "again");
  save.mockRestore();
});

it("keeps the last card for retry until its grade is saved", async () => {
  const save = vi
    .spyOn(api, "reviewCard")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ card });
  const queue = [{ card, practice: 0 }];
  await expect(nextReview(queue, "easy")).rejects.toThrow("offline");
  expect(queue).toHaveLength(1);
  expect(await nextReview(queue, "easy")).toEqual([]);
  expect(save).toHaveBeenCalledTimes(2);
  save.mockRestore();
});

it("sends every sprint answer in order", async () => {
  const save = vi.spyOn(api, "saveDrill").mockResolvedValue();
  const noun = NOUNS.find((n) => n.g === "m")!;
  const answers = Array.from({ length: 65 }, (_, i) => i < 60);
  await saveSprint(answers.map((ok) => ({ noun, given: ok ? "m" : "f" })));
  expect(save).toHaveBeenCalledExactlyOnceWith({ topic: "gender", answers });
  save.mockRestore();
});

it("answers how it felt with what changes now", () => {
  expect(replyTo("hard", {})).toMatch(/^Good to know\. The next ones are easier/);
  expect(replyTo("hard", { most: true })).toMatch(/^It doesn't get easier than this/);
  expect(replyTo("easy", {})).toBe("Good. The next ones are a level harder.");
  expect(replyTo("easy", { most: true })).toMatch(/real life\.$/);
  expect(replyTo("right", { most: true })).toBe("Good. Then it goes on like this.");
});
