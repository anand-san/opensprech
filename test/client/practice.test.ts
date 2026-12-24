import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vite-plus/test";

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
  expect(nextCards(local(32, 9), now)).toBe("Next ones tomorrow at 9:00");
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
