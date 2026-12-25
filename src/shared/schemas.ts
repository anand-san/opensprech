// Runtime validation for the Worker. Browser code uses type-only imports via api.ts.
import { z } from "zod";

import { EXAMS, type ExamId } from "./content/exams.ts";
import { EASE_IDS, NEED_IDS, needFits } from "./content/needs.ts";
import { TOPIC_IDS } from "./content/topics.ts";
import { isIn } from "./german/spot.ts";
import { LANGUAGE_CODES, type LanguageCode } from "./languages.ts";

const EXAM_IDS = EXAMS.map((exam) => exam.id) as [ExamId, ...ExamId[]];
const text = (max: number) => z.string().trim().max(max);
const needed = (max: number, message: string) => text(max).min(1, message);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-03-14");

export const levelSchema = z.enum(["A1", "A2", "B1", "B2"]);
export const paceSchema = z.enum(["patient", "real"]);

function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const profileSchema = z
  .object({
    level: levelSchema,
    goal: z.enum(["life", "exam", "work", "love", "fun"]),
    language: z.enum(LANGUAGE_CODES),
    pace: paceSchema,
    timezone: z.string().max(64).refine(isTimezone, "That isn't a time zone"),
    examId: z.enum(EXAM_IDS).nullable(),
    examDate: day.nullable(),
    onboarded: z.literal(true),
  })
  .partial();
export type ProfileInput = z.input<typeof profileSchema>;

export const talkPaceSchema = z.object({ pace: paceSchema });

const realDay = z.iso.date("Use a date like 2027-03-14").nullable();

/** What a learning plan is made from. */
export const planSchema = z
  .object({
    goal: profileSchema.shape.goal.unwrap(),
    need: z.enum(NEED_IDS),
    ease: z.enum(EASE_IDS),
    level: levelSchema,
    examId: z.enum(EXAM_IDS).optional(),
    examDate: z.iso.date("Use a date like 2027-03-14").nullable().optional(),
    /** When the real conversation is. */
    realDay: realDay.optional(),
    /** What they missed in the level check. */
    weak: z.array(z.enum(TOPIC_IDS)).max(12).default([]),
    language: profileSchema.shape.language,
    timezone: profileSchema.shape.timezone,
  })
  .refine(({ goal, need }) => needFits(goal, need), "Pick one of the answers")
  .refine(({ goal, examId }) => goal !== "exam" || examId, "Say which exam it is");
export type PlanInput = z.input<typeof planSchema>;

export const planChangeSchema = z.union(
  [
    /** How the last conversation was. */
    z.strictObject({ felt: z.enum(["easy", "right", "hard"]) }),
    z.strictObject({ realDay }),
    /** Something else in the place of this one. */
    z.strictObject({ swap: z.enum(["first", "second", "third"]) }),
  ],
  "Say what to change",
);
export type PlanChange = z.input<typeof planChangeSchema>;

/** "I didn't say that", and taking that back. */
export const dismissSchema = z.object({
  wrong: needed(2000, "Say which correction"),
  undo: z.boolean().default(false),
});
/** "I did say that", about words we took for misheard. */
export const didSaySchema = z.object({ heard: needed(2000, "Say which words") });

/** When the real one is. A time alone says nothing, so it's ignored without a day. */
const when = {
  day: z.iso.date("Use a date like 2027-03-14").nullable().default(null),
  time: z.iso.time({ precision: -1, error: "Use a time like 14:30" }).nullable().default(null),
};
export const appointmentSchema = z.object({ talkId: needed(80, "Pick a rehearsal"), ...when });
export type AppointmentInput = z.input<typeof appointmentSchema>;

/** When they want to go on with a story. It's only in their calendar, not here. */
export const reminderSchema = z.object({ day: z.iso.date(), time: when.time });

/** How the real one went. */
export const wentSchema = z.object({
  outcome: z.enum(["german", "partly", "english"]),
  /** What they didn't understand there, in any language. Left out: it stays as it was. */
  missed: text(600).optional(),
});
export type WentInput = z.input<typeof wentSchema>;

export const startTalkSchema = z.discriminatedUnion("kind", [
  // Meeting the person from an earlier conversation again
  z.object({ kind: z.literal("next"), talkId: needed(80, "Pick a conversation") }),
  // The same rehearsal once more: same person, same scene
  z.object({ kind: z.literal("again"), talkId: needed(80, "Pick a conversation") }),
  // What they didn't understand in the real one, with the same person
  z.object({ kind: z.literal("missed"), appointmentId: needed(80, "Pick an appointment") }),
  z.object({
    kind: z.literal("scene"),
    sceneId: needed(80, "Pick a scene"),
    pace: paceSchema,
    /** Who their partner is in scenes about love. The browser remembers it, their account doesn't. */
    partner: z.enum(["male", "female"]).optional(),
  }),
  z.object({
    kind: z.literal("rehearsal"),
    /** What's coming up, in the learner's own words, in any language. */
    situation: text(1200).min(15, "Describe the conversation in a sentence or two"),
    mode: z.enum(["in-person", "outgoing-call"]),
    letterId: z.string().max(60).optional(),
    pace: paceSchema,
    ...when,
  }),
  z.object({
    kind: z.literal("words"),
    pace: paceSchema,
    /** The cards just reviewed. Without them, the server picks. */
    cardIds: z.array(z.string().min(1).max(64)).min(3).max(20).optional(),
  }),
  z.object({
    kind: z.literal("exam"),
    examId: z.enum(EXAM_IDS),
    partId: needed(40, "Pick a part"),
    promptId: needed(60, "Pick a task"),
  }),
]);
export type StartTalkInput = z.input<typeof startTalkSchema>;

/** Ten lively minutes have more than a hundred. */
export const MAX_TURNS = 160;
export const TALK_FULL = "That's a long conversation. Finish it to see your review.";
const turnText = z
  .string()
  .trim()
  .min(1, "Say something first")
  .regex(/^[^\0]*$/, "Please use plain text.");
export const turnTextSchema = z.object({
  text: turnText.max(1500, "Use up to 1,500 characters per turn."),
});

/** How somebody likes to be spoken to on a live call. */
export const goLiveSchema = z.object({
  /** Seconds of silence before it's the other side's turn. */
  patience: z.number().min(0.5).max(6).default(1.6),
  /** 1 is how fast the voice normally speaks. */
  rate: z.number().min(0.6).max(1.4).default(1),
  /** People talk around them, or a television is on. */
  noisy: z.boolean().default(false),
});
export type GoLiveInput = z.input<typeof goLiveSchema>;

/** What stands in the transcript for an answer that nobody could make out. */
export const NOT_UNDERSTOOD = "…";

/** What was said on a live call, as the browser heard it. Sending a turn again corrects it. */
export const liveTurnsSchema = z.object({
  turns: z
    .array(
      z.object({
        position: z
          .number()
          .int()
          .min(0)
          .max(MAX_TURNS - 1, TALK_FULL),
        role: z.enum(["learner", "partner"]),
        // Several stretches without an answer in between are one turn
        text: turnText.max(6000, TALK_FULL),
        seconds: z.number().min(0).max(600).nullable(),
        thinking: z.number().min(0).max(600).nullable(),
      }),
    )
    .min(1)
    .max(MAX_TURNS, TALK_FULL),
});
export type LiveTurnsInput = z.input<typeof liveTurnsSchema>;

export const addCardsSchema = z.object({
  cards: z
    .array(
      z.object({
        front: needed(200, "The German side is empty"),
        back: text(400).default(""),
        example: text(400).default(""),
        kind: z.enum(["word", "phrase"]).default("word"),
      }),
    )
    .min(1, "Nothing to add")
    .max(500, "Add at most 500 cards at a time"),
  source: text(60).default("own"),
});
export type AddCardsInput = z.input<typeof addCardsSchema>;

export const editCardSchema = z.object({
  front: needed(200, "The German side is empty").optional(),
  back: text(400).optional(),
  example: text(400).optional(),
});

export const reviewCardSchema = z.object({ grade: z.enum(["again", "hard", "good", "easy"]) });

export const lookupSchema = z.object({
  word: needed(80, "Type a word"),
  sentence: text(400).optional(),
});

export const drillResultSchema = z.object({
  topic: z.enum(TOPIC_IDS),
  // A round is ten. A fast sprint can run far past that
  answers: z.array(z.boolean()).min(1).max(600),
});
export type DrillResultInput = z.input<typeof drillResultSchema>;

export const writingSchema = z.object({
  examId: z.enum(EXAM_IDS),
  partId: needed(40, "Pick a part"),
  promptId: needed(60, "Pick a task"),
  text: text(5000).min(20, "Write a little more first"),
});

export const outcomeSchema = z.object({
  examId: z.enum(EXAM_IDS),
  passed: z.boolean(),
  speaking: z.number().int().min(0).max(100).nullable().default(null),
  writing: z.number().int().min(0).max(100).nullable().default(null),
});
export type OutcomeInput = z.input<typeof outcomeSchema>;

export const feedbackSchema = z
  .object({
    talkId: z.uuid().optional(),
    /** Whether a review helped. */
    helped: z.boolean().optional(),
    /** Left out, what they wrote before stays. */
    text: text(2000).optional(),
  })
  .refine((f) => f.text || (f.talkId && f.helped !== undefined), "Write something first");
export type FeedbackInput = z.input<typeof feedbackSchema>;

export const letterTextSchema = z.object({
  text: text(12_000).min(40, "Paste the whole letter"),
});
export const letterPatchSchema = z.object({ done: z.boolean() });
export const replySchema = z.object({
  intent: text(600).min(5, "Say what you want to answer"),
});

/* ── What models must answer with ──────────────────────────────────────── */

/** An answer in the wrong language counts as none, and gets another try. */
export const explained = <T extends z.ZodType>(
  schema: T,
  language: LanguageCode,
  texts: (value: z.output<T>) => string[],
) => schema.refine((value) => texts(value).every((text) => isIn(text, language)), "wrong language");

/** What a review says about the German, and what it says about the conversation. */
export const languageModelSchema = z.object({
  corrections: z
    .array(
      z.object({
        wrong: z.string(),
        right: z.string(),
        topic: z.enum([...TOPIC_IDS, "word-choice"]),
        why: z.string(),
        weight: z.enum(["blocks", "noticeable", "small"]),
      }),
    )
    // Tells the model where to stop. More is cut off later, not refused.
    .meta({ maxItems: 8 }),
  native: z
    .array(z.object({ said: z.string(), better: z.string(), why: z.string() }))
    .meta({ maxItems: 3 }),
});
export const reviewModelSchema = z.object({
  /** Written first, so that everything after it is true. Nobody gets to see it. */
  facts: z.array(
    z.object({
      point: z.string(),
      /** Only what the task asks for decides the outcome, not every question the partner had. */
      from: z.enum(["task", "partner"]),
      line: z.string(),
      settled: z.boolean(),
    }),
  ),
  outcome: z.enum(["reached", "partly", "missed"]),
  summary: z.string(),
  wentWell: z.array(z.string()),
  words: z.array(z.object({ de: z.string(), meaning: z.string(), example: z.string() })),
  tip: z.string(),
});

/** The second opinion on what a review wants to say. `reason` first, so the verdict follows from it. */
export const checkModelSchema = z.object({
  corrections: z.array(
    z.object({
      id: z.number(),
      reason: z.string(),
      verdict: z.enum(["mistake", "fine", "unsure"]),
    }),
  ),
  tips: z.array(
    z.object({ id: z.number(), reason: z.string(), verdict: z.enum(["better", "same", "worse"]) }),
  ),
});

/** Words that may have been misheard. With a place for real mistakes, fewer of those get excused. */
export const misheardModelSchema = z.object({
  odd: z.array(
    z.object({
      heard: z.string(),
      meant: z.string(),
      reason: z.string(),
      whose: z.enum(["machine", "learner"]),
    }),
  ),
});
/** The second opinion on them. */
export const misheardCheckSchema = z.object({
  places: z.array(
    z.object({
      id: z.number(),
      wants: z.string(),
      odd: z.string(),
      reason: z.string(),
      verdict: z.enum(["misheard", "said"]),
    }),
  ),
});

/** Whole sentences, after their corrections. */
export const sentenceModelSchema = z.object({
  sentences: z.array(
    z.object({ id: z.number(), reason: z.string(), right: z.boolean(), order: z.string() }),
  ),
});

const band = z.enum(["A", "B", "C", "D", "E"]);
const criteria = <T extends z.ZodType>(value: T) =>
  z.object({ task: value, interaction: value, vocabulary: value, grammar: value });

export const examModelSchema = z.object({
  notes: criteria(z.string()),
  bands: criteria(band),
  priority: z.string(),
});

export const writingModelSchema = languageModelSchema.pick({ corrections: true });

export const modelAnswerSchema = z.object({ model: z.string() });

export const helpModelSchema = z.object({
  /** Written first, so that the ideas fit. Nobody sees them. */
  asked: z.string(),
  open: z.string(),
  ideas: z.array(z.object({ de: z.string(), meaning: z.string() })),
});

export const translationModelSchema = z.object({ meaning: z.string() });

export const wordModelSchema = z.object({
  known: z.boolean(),
  de: z.string(),
  meaning: z.string(),
  example: z.string(),
  exampleMeaning: z.string(),
  note: z.string(),
});

export const sceneModelSchema = z.object({
  title: z.string(),
  place: z.string(),
  register: z.enum(["du", "Sie"]),
  role: z.string(),
  gender: z.enum(["male", "female", "any"]).catch("any"),
  goal: z.string(),
  complication: z.string(),
  situation: z.string(),
  mission: z.string(),
  keyVocab: z.array(z.string()),
});

export const letterModelSchema = z.object({
  isLetter: z.boolean(),
  title: z.string(),
  sender: z.string(),
  gist: z.string(),
  urgency: z.enum(["none", "soon", "now"]),
  deadline: z.string().nullable(),
  deadlineSource: z.enum(["printed", "counted"]),
  actions: z.array(z.object({ what: z.string(), by: z.string().nullable() })),
  passages: z.array(z.object({ german: z.string(), meaning: z.string() })),
  words: z.array(z.object({ de: z.string(), meaning: z.string(), example: z.string() })),
  facts: z.array(z.object({ label: z.string(), value: z.string() })),
});

export const replyModelSchema = z.object({
  subject: z.string(),
  body: z.string(),
  meaning: z.string(),
  note: z.string(),
});
