/** Shared API contracts. Keep runtime validation out of browser bundles. */
import type { Bands, Criterion, ExamId, SkillReadiness } from "./content/exams.ts";
import type { Ease, NeedId } from "./content/needs.ts";
import type { TopicId } from "./content/topics.ts";
import type { LanguageCode } from "./languages.ts";
import type { Metered, PlanSlug } from "./plans.ts";

export type {
  AddCardsInput,
  AppointmentInput,
  DrillResultInput,
  GoLiveInput,
  LiveTurnsInput,
  FeedbackInput,
  OutcomeInput,
  PlanChange,
  PlanInput,
  WentInput,
  ProfileInput,
  StartTalkInput,
} from "./schemas.ts";

export type Level = "A1" | "A2" | "B1" | "B2";

/** GET /api/config: what this deployment has switched on. */
export interface AppConfig {
  environment: string;
  auth: { emailOtp: boolean; google: boolean };
  payments: { enabled: boolean; plans: PlanSlug[] };
  analytics: { token: string; host: string } | null;
}

/** GET /api/billing */
export interface Billing {
  plan: PlanSlug;
  status: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface Allowance {
  used: number;
  limit: number;
  /** guest: once and for all, without an account. */
  per: "day" | "week" | "month" | "guest";
  nextWeek?: string;
}

/* ── profile and today ─────────────────────────────────────────────────── */

export type Goal = "life" | "exam" | "work" | "love" | "fun";
/** patient: slower and simpler. real: like people really talk. */
export type Pace = "patient" | "real";

export interface Profile {
  level: Level;
  levelKnown: boolean;
  goal: Goal;
  language: LanguageCode;
  pace: Pace;
  timezone: string;
  examId: ExamId | null;
  examDate: string | null;
  onboarded: boolean;
}

export type ActivityKind = "talk" | "cards" | "drill" | "exam" | "letter";
export interface ActivityDay {
  /** YYYY-MM-DD in the learner's time zone. */
  day: string;
  counts: Partial<Record<ActivityKind, number>>;
}

/** GET /api/today */
export interface Today {
  name: string;
  guest: boolean;
  profile: Profile;
  plan: PlanSlug;
  allowance: Record<Metered, Allowance>;
  /** Minutes of live calls. null when there are none here. */
  live: Allowance | null;
  /** Today's date for the learner. */
  day: string;
  cards: { due: number; total: number; nextDueAt: string | null };
  /** The topic worth drilling next, and why. */
  drill: { topic: TopicId; reason: "mistakes" | "plan" | "weak" | "new"; mistakes: number };
  learningPlan: LearningPlan | null;
  /** Somebody who'd like to talk to you again. */
  next: Next | null;
  scene: SceneCard;
  /** Left in the middle, in the last two days. */
  openTalk: { id: string; title: string; motif: string } | null;
  /** The part of their exam that's next: not tried yet, or the weakest. */
  examPart: string | null;
  /** A mistake from another day that's due. */
  mistake: { id: string; wrong: string; front: string; back: string } | null;
  /** Days with something practised, ever. */
  activeDays: number;
  letters: {
    id: string;
    title: string;
    deadline: string;
    deadlineSource?: LetterAnalysis["deadlineSource"];
  }[];
  /** How their exam went is written down. */
  examRecorded: boolean;
  /**
   * Real conversations with a date: still to come, the next one first, then those just over.
   * With an outcome only as long as what they didn't understand there waits to be rehearsed.
   */
  appointments: ComingUp[];
  /** The last seven days, oldest first. */
  week: ActivityDay[];
}

/** What's coming up for them, and three conversations for it. Nothing in it has a date. */
export interface LearningPlan {
  need: NeedId;
  ease: Ease;
  round: number;
  /** When the real conversation is. */
  realDay: string | null;
  /** The one the plan was made for. Its scenes can be easier or harder. */
  level: Level;
  /** Nobody has said yet how this round feels. */
  askHow: boolean;
  /** All done, or their exam is over. */
  over: boolean;
  /** What to drill in between, and how often it went wrong when they were talking. */
  focus: { topic: TopicId; why: "mistakes" | "check" | "need"; mistakes: number };
  /** In the order to show them. */
  steps: PlanStep[];
  /** Right after they've said how it was: it doesn't get any easier, or harder, than this. */
  most?: boolean;
}

export interface PlanStep {
  slot: "first" | "second" | "third";
  /** own: a conversation they describe. next: the same person again. words: built around their cards. */
  kind: "scene" | "own" | "exam" | "next" | "words";
  done: boolean;
  /** Done: the one with its review. Their own: a rehearsal nobody has said anything in yet. */
  talkId: string | null;
  /** In German. null for their own and for words. */
  title: string | null;
  summary: string | null;
  /** Why this one. */
  why: string;
  level: Level | null;
  mode: SceneMode | null;
  motif: string;
  sceneId?: string;
  examId?: ExamId;
  partId?: string;
  next?: Next;
}

/* ── talking ───────────────────────────────────────────────────────────── */

export type SceneMode = "in-person" | "incoming-call" | "outgoing-call";

/** A scene as the library shows it. What goes wrong in it stays a surprise. */
export interface SceneCard {
  id: string;
  title: string;
  summary: string;
  category: string;
  level: Level;
  mode: SceneMode;
  motif: string;
  place: string;
  register: "du" | "Sie";
  /** They speak English at first, and the learner brings them back to German. */
  english: boolean;
  /** How often this learner has played it. */
  played: number;
}

export interface Person {
  name: string;
  role: string;
  gender: "male" | "female";
  age: number;
  mood: string;
  seed: number;
}

/** `words`: a scene written around words from the learner's cards. */
export type TalkKind = "scene" | "rehearsal" | "words" | "exam";
export type TalkStatus = "active" | "done" | "empty";

export interface Turn {
  position: number;
  role: "learner" | "partner";
  text: string;
}

/** What the learner may see before and during a talk. */
export interface Briefing {
  title: string;
  place: string;
  mode: SceneMode;
  motif: string;
  level: Level;
  register: "du" | "Sie";
  /** With a partner, on a date or with the partner's family. */
  atHome?: true;
  /** The situation, in German. */
  situation: string;
  /** What to get done, in English. null when the scene is open-ended. */
  mission: string | null;
  keyVocab: string[];
  /** What those words mean, in English. */
  glosses?: Record<string, string>;
  /** For beginners: sentences to say out loud before it starts, in German and English. */
  openers?: [de: string, en: string][];
  exam?: {
    examId: ExamId;
    partId: string;
    promptId: string;
    task: string;
    points: string[];
    minutes: number;
    kind: "dialogue" | "monologue";
  };
}

/** A word from the learner's cards that they try to use in a conversation. */
export interface TalkWord {
  /** The card. */
  id: string;
  de: string;
  meaning: string;
  /** null until the conversation is over. */
  used: boolean | null;
}

/** The same person, a few days later. How it goes on depends on how the first conversation went. */
export interface Next {
  /** The conversation it goes on from. */
  talkId: string;
  title: string;
  /** In English, why they're back. */
  teaser: string;
  mode: SceneMode;
  motif: string;
  person: Person;
  /** Where its calendar file is, for two days. Takes `&day=` and `&time=`. */
  file: string;
}

export interface Talk {
  id: string;
  kind: TalkKind;
  status: TalkStatus;
  sceneId: string | null;
  briefing: Briefing;
  person: Person;
  pace: Pace;
  startedAt: string;
  endedAt: string | null;
  turns: Turn[];
  review: Review | null;
  metrics: Metrics | null;
  exam: ExamFeedback | null;
  /** Only in a conversation built around the learner's words. */
  words: TalkWord[];
  /** Whole minutes the next live call may last. null: this one doesn't run as a call. */
  live: number | null;
  /** Set after a conversation that goes on. */
  next: Next | null;
  /** The conversation this one went on from. */
  after: string | null;
  /** Rehearsals only. */
  appointment: Appointment | null;
  gotRight: GotRight | null;
}

/** Wrong in an earlier conversation, right in this one. */
export interface GotRight {
  /** When the earlier one began. */
  at: string;
  wrong: string;
  /** What they said this time. */
  now: string;
  /** Not the same words, but the same rule, this many times. Only where the verb goes to the end. */
  times?: number;
}

/** The real conversation behind a rehearsal. All rehearsals for it share one. */
export interface Appointment {
  id: string;
  /** YYYY-MM-DD and HH:MM on the learner's own clock. */
  day: string | null;
  time: string | null;
  /** Its time has come and gone. */
  over: boolean;
  /** Where its calendar file is, for two days. */
  file: string;
  /** How it went. null: they haven't said. */
  outcome: "german" | "partly" | "english" | null;
  /** What they didn't understand there, in their own words. Empty once they've rehearsed it. */
  missed: string;
}

export interface ComingUp extends Appointment {
  title: string;
  mode: SceneMode;
  /** Its latest rehearsal: not started, left in the middle, or over. */
  talkId: string;
  talk: "fresh" | "begun" | "over";
  /** The latest one with a sheet to take along. */
  sheetId: string | null;
}

/** The way into a live call, or why there isn't one. The device's voice takes over then. */
export type LiveAnswer =
  | {
      url: string;
      /** The call ends by itself after this. */
      seconds: number;
      /**
       * Said to the character, not by the learner: they've left, say it slower, time is nearly up.
       * "again" is what the character says when a sentence got lost. "answerAll": they went on
       * after a pause, so the answer to the first half was stopped. "twice": a question got no answer.
       */
      asides: Record<
        "leaving" | "slower" | "closing" | "again" | "misheard" | "answerAll" | "twice",
        string
      >;
    }
  | { url: null; reason: "off" | "used" | "busy" };

export interface TalkSummary {
  id: string;
  kind: TalkKind;
  /** "neu-im-haus", with "/done" or "/open" when they met again, or "goethe-b1:planen:…" for an exam task. */
  sceneId: string | null;
  title: string;
  motif: string;
  status: TalkStatus;
  startedAt: string;
  outcome: Review["outcome"] | null;
  corrections: number;
  checkFailed?: boolean;
}

/** Events on the stream that POST /api/talks/:id/turn answers with. */
export type TurnEvent =
  | { type: "heard"; text: string }
  | { type: "delta"; text: string }
  | { type: "done"; ended: boolean }
  | { type: "error"; message: string };

export interface Correction {
  wrong: string;
  right: string;
  topic: TopicId | "word-choice";
  why: string;
  /** blocks: people may not understand you. noticeable: they will notice. small: a detail. */
  weight: "blocks" | "noticeable" | "small";
}

export interface Review {
  /** The other person stopped playing, because it sounded as if somebody might harm themselves. Nothing is judged then. */
  care?: true;
  outcome: "reached" | "partly" | "missed";
  /** What happened, in two sentences, in the learner's language. */
  summary: string;
  wentWell: string[];
  corrections: Correction[];
  checkFailed?: boolean;
  /** "I didn't say that": misheard, says the learner. */
  dismissed?: Correction[];
  /** Words that make no sense where they stand, so nobody counts them. "I did say that" brings their corrections back. */
  misheard?: { heard: string; corrections: Correction[] }[];
  /** Sentences that weren't right even with every correction in them. `to`: the same words, reordered. null: nothing to learn. */
  recast?: { from: string; to: string | null }[];
  /** Right already, but a native speaker would say it differently. */
  native: { said: string; better: string; why: string }[];
  words: { de: string; meaning: string; example: string }[];
  /** One thing to try next time. */
  tip: string;
}

/** Measured, not judged. */
export interface Metrics {
  /** Words the learner said. */
  words: number;
  /** Different words, as a share of all of them. */
  variety: number;
  turns: number;
  /** Words a minute while speaking. null for typed talks. */
  pace: number | null;
  /** Average seconds before answering. null for typed talks. */
  thinking: number | null;
  longest: number;
  questions: number;
}

/** POST /api/talks/:id/help */
export interface Help {
  ideas: { de: string; meaning: string }[];
}

/** POST /api/talks/:id/translate */
export interface Translation {
  meaning: string;
}

/* ── cards ─────────────────────────────────────────────────────────────── */

export type CardKind = "word" | "phrase" | "mistake";

export interface Card {
  id: string;
  kind: CardKind;
  front: string;
  back: string;
  example: string;
  wrong: string | null;
  topic: string | null;
  why: string | null;
  source: string;
  dueAt: string;
  reps: number;
  lapses: number;
  /** Days until it's likely forgotten: under 21 counts as learning. */
  stability: number;
  createdAt: string;
}

export interface DueCards {
  cards: Card[];
  due: number;
  nextDueAt: string | null;
  /** What each button would do, by card id: minutes until it comes back. */
  next: Record<string, Record<"again" | "hard" | "good" | "easy", number>>;
}

export interface WordEntry {
  de: string;
  meaning: string;
  example: string;
  exampleMeaning: string;
  note: string;
}

/* ── training ──────────────────────────────────────────────────────────── */

export interface TopicProgress {
  topic: string;
  correct: number;
  wrong: number;
  mistakes: number;
  strength: number;
  practicedAt: string | null;
}

/* ── exams ─────────────────────────────────────────────────────────────── */

export interface ExamFeedback {
  examId: ExamId;
  partId: string;
  promptId: string;
  bands: Bands;
  percent: number;
  low: number;
  high: number;
  notes: Record<Criterion, string>;
  /** The one change worth the most points. */
  priority: string;
  /** Writing only. */
  corrections?: Correction[];
  model?: string;
}

export interface ExamAttempt {
  id: string;
  examId: ExamId;
  partId: string;
  promptId: string;
  talkId: string | null;
  text: string | null;
  createdAt: string;
  feedback: ExamFeedback;
}

/** GET /api/exams */
export interface ExamsResponse {
  readiness: Partial<Record<ExamId, SkillReadiness[]>>;
  attempts: Omit<ExamAttempt, "text">[];
  outcomes: Partial<Record<ExamId, { passed: boolean }>>;
}

/* ── letters ───────────────────────────────────────────────────────────── */

export interface LetterAnalysis {
  title: string;
  sender: string;
  /** In the learner's language. */
  gist: string;
  urgency: "none" | "soon" | "now";
  deadlineSource?: "printed" | "counted";
  actions: { what: string; by: string | null }[];
  /** Sentences that matter, in plain words. */
  passages: { german: string; meaning: string }[];
  words: { de: string; meaning: string; example: string }[];
  /** Amounts, reference numbers and such, as printed. */
  facts: { label: string; value: string }[];
}

export interface Letter {
  id: string;
  title: string;
  sender: string;
  text: string;
  analysis: LetterAnalysis;
  deadline: string | null;
  done: boolean;
  createdAt: string;
}

export interface LetterReply {
  subject: string;
  body: string;
  meaning: string;
  /** What the letter wants besides an answer, such as a form or a signature. "" if nothing. */
  note: string;
}

/* ── progress ──────────────────────────────────────────────────────────── */

export interface Progress {
  days: ActivityDay[];
  talks: { id: string; title: string; startedAt: string; metrics: Metrics }[];
  topics: TopicProgress[];
  cards: {
    learning: number;
    known: number;
    mistakes: number;
    /** Mistakes they got right the last time they came back. */
    right: number;
    /** Right for so long that they won't come back soon. */
    fixed: number;
  };
  spokenWords: number;
  /** Conversations they rehearsed for and then really had, and how many were all in German. */
  real: { total: number; german: number };
}

/** POST /api/speech/check */
export interface SpeechCheck {
  heard: string;
  words: { word: string; ok: boolean }[];
  correct: boolean;
}

/** Every error the API returns has this shape. */
export interface ApiError {
  error: { code: string; message: string };
}
