/**
 * Live calls: a conversation as a real call with a natural voice, run by Vapi.
 *
 * They cost money by the second. So a call reserves its longest possible length
 * before it starts, in one statement, and gives back what it didn't use when it's
 * settled: its real length is written down and Vapi's copy of it is deleted.
 */
import type { LiveAnswer, Allowance, Level, Pace, Person } from "@/shared/api.ts";
import { GUEST_LIVE_MINUTES, LIVE_MINUTES_A_DAY, PLANS } from "@/shared/plans.ts";

import { guestAddress, testScale } from "./plans.ts";
import { getBilling } from "./billing.ts";
import { localDay } from "./learner.ts";
import { likelyWords } from "./likely-words.ts";
import { capture } from "./posthog.ts";
import { LOVE, type Scene } from "./scenes.ts";
import { asidesFor, livePrompt, quietPrompt, talkPrompt } from "./talk-prompt.ts";
import { type Assistant, ONE_CALL, vapi } from "./vapi.ts";

/** No conversation needs longer. */
const LONGEST = 600;
/** Less than this isn't worth picking up the phone for. */
const SHORTEST = 60;

interface Learner {
  id: string;
  guest: boolean;
}

/* ── the call ──────────────────────────────────────────────────────────── */

/**
 * The voices people chose in testing: Microsoft's newest, one for each gender,
 * with an older one standing in should it fail. They get no age or mood: with
 * those settings the voice spoke a quarter slower or not at all.
 */
const VOICES = {
  male: { voiceId: "de-DE-Klaus:MAI-Voice-2", standIn: "de-DE-ConradNeural" },
  female: { voiceId: "de-DE-Mia:MAI-Voice-2", standIn: "de-DE-KatjaNeural" },
} as const;

const between = (low: number, value: number, high: number) =>
  Number(Math.min(high, Math.max(low, value)).toFixed(2));

export interface CallOptions {
  scene: Scene;
  person: Person;
  pace: Pace;
  level: Level;
  words: string[];
  /** What was said the last time these two talked. */
  before: string;
  turns: { role: "learner" | "partner"; text: string }[];
  /** Seconds of silence before it's the character's turn. */
  patience: number;
  rate: number;
  /** It's loud around the learner. */
  noisy?: boolean;
  seconds: number;
}

/** Long histories are read again for every reply. Keep the full text for the review. */
export function recentTurns(turns: CallOptions["turns"]) {
  return turns.slice(-30).map(({ role, text }) => ({ role, text: text.slice(0, 500) }));
}

/**
 * How long a pause may last, by what was said before it. The first that fits counts:
 * a question gets its answer at once, "ich möchte …" gets time. After "Ja." a
 * beginner is often still looking for the rest ("Ja. … Ein Kaffee, bitte.").
 * Vapi reads these with RE2: with a lookahead or a backreference, no call starts at all.
 */
const QUESTION = "\\?\\s*$";
const SHORT =
  "^((ja|nein|nee|doch|okay|ok|genau|gut|danke|bitte|gerne?|stimmt|richtig|klar|alles|natürlich|vielen dank|danke sehr|bitte sehr|sehr gerne?|sehr gut|wie bitte|(ich )?verstehe|ach so|aha|ah|oh)[\\s,.!?]*)+$";
const UNFINISHED =
  "(^|\\s)(und|oder|aber|weil|dass|denn|wenn|ob|also|äh|ähm|hm|für|von|im|am|in|zur|zum|beim|ohne|dem|ein|eine|einen|einem|einer|mein|meine|meinen|meinem|meiner|kein|keine|keinen|sehr|(ich|wir) (möchten?|haben?|hab|bin|sind|will|wollen|kann|können|muss|müssen|brauchen?|war|waren)|(aber|weil|dass|wenn|ob) (ich|wir|er|sie|es|du|das)|und (ich|wir|er|es|das)|(komme|kommen|bin|sind) aus|lust auf|nach|es gibt|hier (ist|spricht)|heiße|name ist)[\\s.,…]*$";
/** "Hallo. … Ich habe einen Termin." */
const GREETING = "^((hallo|hi|hey|moin|servus|grüß gott|guten? (tag|morgen|abend))[\\s,.!…]*)+$";
/**
 * Only a subject, or a subject and its verb: "Ich arbeite … in einem Hotel." Beginners
 * search most right there. Not "Das mache ich gerne.", so it has to begin a sentence.
 */
const BEGUN =
  "(^|[.,!?…]\\s*)((ja|nein|und|aber|also|okay|ok|gut|dann|hallo|hi|hey|moin|guten tag|entschuldigung)[ ,]+)*(ich|wir|ich[\\s.,…]+[a-zäöüß]+e)[\\s.,…]*$";
const DIGIT =
  "(\\d|(^|[\\s.,…])(null|eins|zwei|zwo|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|hundert|tausend|[a-zäöüß]*(zwan|drei|vier|fünf|sech|sieb|acht|neun)(zig|ßig|zehn)))[\\s.,…]*$";
/** The recognizer hears in the voice that more is to come: "Ich komme aus ..." */
const TRAILS_OFF = "(\\.\\.\\.|…)\\s*$";
const anyCase = [{ type: "ignore-case" as const, enabled: true }];

/** What people say while they listen. It isn't meant as an interruption. */
const LISTENING = [
  "ja",
  "ja ja",
  "ja genau",
  "ja okay",
  "ja gut",
  "ja klar",
  "genau",
  "okay",
  "ok",
  "okay gut",
  "ok gut",
  "gut",
  "mhm",
  "mm",
  "hm",
  "hmm",
  "aha",
  "ah",
  "ah ja",
  "ah okay",
  "ach so",
  "achso",
  "oh",
  "äh",
  "ähm",
  "stimmt",
  "richtig",
  "klar",
  "alles klar",
  "verstehe",
  "ich verstehe",
  "super",
];

/**
 * Who writes along. It understood strong accents best of twelve, half a second after the
 * last word, and leaves "weil ich muss arbeiten" as it was said. It's told the words that are
 * likely here, which is how it knows "Ciabatta".
 */
function hearing({ scene, person, words }: CallOptions): Assistant["transcriber"] {
  return {
    provider: "soniox",
    // Newer than the package's list of models
    model: "stt-rt-v6" as "stt-rt-v5",
    languages: ["de"],
    customVocabulary: likelyWords(scene, person, words),
    contextGeneral: [
      { key: "topic", value: "Rollenspiel zum Deutschüben" },
      { key: "speaker", value: "lernt Deutsch, ausländischer Akzent, macht Grammatikfehler" },
      // Else "einen Kaffee" turns into "1 Kaffee", and nobody knows which article they used
      {
        key: "number format",
        value: "numbers as words, never digits: ein, eine, einen, zwei, drei",
      },
    ],
    fallbackPlan: { transcribers: [{ provider: "azure", language: "de-DE" }] },
  };
}

/** Everything Vapi needs to know. The settings come from a few dozen real calls with learners. */
export function assistantFor(options: CallOptions): Assistant {
  const { scene, person, pace, level, words, before, turns, patience, rate, noisy, seconds } =
    options;
  const voice = VOICES[person.gender];
  // Beginners hear one long word otherwise
  const calm = level === "A1" ? 0.85 : 0.92;
  const speed = between(0.7, rate * (pace === "patient" ? calm : 1), 1.3);
  // In the middle of a sentence they're still looking for the word. A finished one is answered as soon as ever
  const searching = patience + (level === "A1" && pace === "patient" ? 0.9 : 0);
  const quietAfter = pace === "patient" ? 25 : 15;
  return {
    name: ONE_CALL,
    transcriber: hearing(options),
    model: {
      provider: "openai",
      // Newer than the package's list of models
      model: "gpt-6.1-terra" as "gpt-5.6-terra",
      reasoningEffort: "none",
      serviceTier: "fast",
      messages: [
        {
          role: "system",
          content: livePrompt(talkPrompt(scene, person, pace, level, words, before), scene, turns),
        },
        ...recentTurns(turns).map((turn) => ({
          role: turn.role === "learner" ? ("user" as const) : ("assistant" as const),
          content: turn.text,
        })),
      ],
    },
    voice: {
      provider: "microsoft",
      voiceId: voice.voiceId,
      ...(speed !== 1 && { speed }),
      // Vapi's own formatting reads "21:15 Uhr" as "211 05:00 Uhr". The voice knows better.
      chunkPlan: { minCharacters: 10, formatPlan: { enabled: false } },
      fallbackPlan: { voices: [{ provider: "azure", voiceId: voice.standIn }] },
    },
    firstMessageMode: "assistant-speaks-first-with-model-generated-message",
    // The character hangs up by saying goodbye. As a tool it hung up in the middle of scenes.
    endCallPhrases: [
      "Auf Wiedersehen",
      "Auf Wiederhören",
      "Wiederschauen",
      "Tschüss",
      "Tschau",
      "Ciao",
      // "Das sehe ich mir bis morgen an" isn't a goodbye, and nor is "Ich hatte keine gute
      // Nacht". What people say at home (scene.bye) the app understands, and hangs up itself
    ],
    // In a quiet room Vapi's filter took quiet or foreign-sounding words for noise. In a café
    // it's the other way round: without it, the next table's words end up in the learner's
    // mouth, and the call waits for ever for them to finish
    backgroundSpeechDenoisingPlan: { smartDenoisingPlan: { enabled: noisy === true } },
    // A cough, a chair or a "mhm" doesn't cut anybody off, words do
    stopSpeakingPlan: { numWords: 1, acknowledgementPhrases: LISTENING },
    startSpeakingPlan: {
      waitSeconds: 0.4,
      smartEndpointingPlan: { provider: "vapi" },
      // Whoever says themselves when they're done (patience 4) isn't answered at a pause
      ...(patience < 4 && {
        customEndpointingRules: [
          { type: "customer", regex: QUESTION, regexOptions: anyCase, timeoutSeconds: 0.3 },
          {
            type: "customer",
            regex: SHORT,
            regexOptions: anyCase,
            timeoutSeconds: pace === "patient" ? 1.4 : 0.3,
          },
          {
            type: "customer",
            regex: GREETING,
            regexOptions: anyCase,
            timeoutSeconds: between(1, searching, 3),
          },
          {
            type: "customer",
            regex: UNFINISHED,
            regexOptions: anyCase,
            timeoutSeconds: between(1.5, searching + 1, 5),
          },
          {
            type: "customer",
            regex: TRAILS_OFF,
            timeoutSeconds: between(1.2, searching + 0.5, 4),
          },
          {
            type: "customer",
            regex: BEGUN,
            regexOptions: anyCase,
            timeoutSeconds: between(1.5, searching + 0.7, 5),
          },
          // Numbers come in pieces: "0176 … 555 … 0123"
          {
            type: "both",
            assistantRegex: "nummer|geburtsdatum|iban|buchstabier",
            assistantRegexOptions: anyCase,
            customerRegex: DIGIT,
            customerRegexOptions: anyCase,
            timeoutSeconds: between(1.2, patience + 0.5, 4),
          },
        ],
      }),
      // There's a full stop at almost every pause, so the first of these is the one that counts
      transcriptionEndpointingPlan: {
        onPunctuationSeconds: between(0.2, patience - 1, 3),
        onNoPunctuationSeconds: between(1, patience + 0.2, 3),
        onNumberSeconds: between(0.3, patience - 1.1, 3),
      },
    },
    hooks: [
      {
        on: "customer.speech.timeout",
        options: {
          timeoutSeconds: quietAfter,
          triggerMaxCount: 2,
          triggerResetMode: "onUserSpeech",
        },
        do: [{ type: "say", prompt: quietPrompt(person, Boolean(scene.english)) }],
      },
    ],
    backgroundSound: "off",
    silenceTimeoutSeconds: quietAfter * 3 + 15,
    maxDurationSeconds: seconds,
    customerJoinTimeoutSeconds: 30,
    // Nothing is recorded, and nothing is worked out about the call afterwards
    artifactPlan: {
      recordingEnabled: false,
      loggingEnabled: false,
      pcapEnabled: false,
      transcriptPlan: { enabled: false },
      fullMessageHistoryEnabled: false,
    },
    analysisPlan: { summaryPlan: { enabled: false }, successEvaluationPlan: { enabled: false } },
    monitorPlan: { listenEnabled: false },
    clientMessages: [
      "assistant.speechStarted",
      "speech-update",
      "status-update",
      "transcript",
      "user-interrupted",
      "voice-input",
      // One value too few in the package's types: it takes a list
    ] as unknown as Assistant["clientMessages"],
  };
}

/** Long turns by one person don't work as a call: every pause would hand over the word. */
export const runsAsCall = (scene: Scene): boolean => scene.exam?.kind !== "monologue";

/* ── the budget ────────────────────────────────────────────────────────── */

interface Budget {
  /** Guests only: what all guests at one address use counts together. */
  address: string | null;
  period: string;
  /** Seconds in this period. */
  limit: number;
}

async function budgetOf(db: D1Database, user: Learner, timezone: string): Promise<Budget> {
  if (user.guest) {
    return {
      address: await guestAddress(db, user.id),
      period: "guest",
      limit: GUEST_LIVE_MINUTES * 60,
    };
  }
  const [{ plan }, own] = await Promise.all([
    getBilling(db, user.id),
    db
      .prepare("SELECT live_minutes FROM profile WHERE user_id = ?")
      .bind(user.id)
      .first<number | null>("live_minutes"),
  ]);
  return {
    address: null,
    period: localDay(timezone).slice(0, 7),
    limit: (own ?? PLANS[plan].liveMinutes) * 60,
  };
}

const usedBy = (db: D1Database, userId: string, period: string) =>
  db
    .prepare(
      "SELECT COALESCE(SUM(seconds), 0) AS used FROM live_call WHERE user_id = ? AND period = ?",
    )
    .bind(userId, period)
    .first<number>("used");

/** For the plan page. null when there are no live calls here. */
export async function liveAllowance(
  db: D1Database,
  user: Learner,
  timezone: string,
): Promise<Allowance | null> {
  if (!vapi()) return null;
  const { period, limit } = await budgetOf(db, user, timezone);
  const used = (await usedBy(db, user.id, period)) ?? 0;
  return {
    used: Math.min(limit / 60, Math.ceil(used / 60)),
    limit: limit / 60,
    per: user.guest ? "guest" : "month",
  };
}

/** Whole minutes the next call may last. 0: used up. null: this conversation doesn't run as a call. */
export async function liveMinutesLeft(
  db: D1Database,
  user: Learner,
  timezone: string,
  scene: Scene,
): Promise<number | null> {
  if (!vapi() || !runsAsCall(scene)) return null;
  const budget = await budgetOf(db, user, timezone);
  const left = await db
    .prepare(room)
    .bind(...budgetArgs(user, budget))
    .first<number>("seconds");
  return Math.floor((left ?? 0) / 60);
}

// Preview and reservation have the same limits. Only the reservation is binding.
const spent = (where: string) => `(SELECT COALESCE(SUM(seconds), 0) FROM live_call WHERE ${where})`;
const room = `SELECT seconds FROM (
  SELECT MIN(
    ?1,
    ?2 - ${spent("user_id = ?3 AND period = ?4")},
    ?5 - ${spent("started_at > ?6")},
    CASE WHEN ?7 = 1 THEN ?8 - ${spent("guest = 1 AND started_at > ?6")} ELSE ?1 END,
    CASE WHEN ?7 = 1 THEN ?12 - ${spent("address = ?11 AND started_at > ?6")} ELSE ?1 END
  ) AS seconds
) WHERE seconds >= ?9
  AND (SELECT COUNT(*) FROM live_call WHERE user_id = ?3 AND started_at > ?6) < ?10`;

function budgetArgs(user: Learner, budget: Budget) {
  return [
    LONGEST,
    budget.limit,
    user.id,
    budget.period,
    LIVE_MINUTES_A_DAY.all * 60,
    new Date(Date.now() - 86_400_000).toISOString(),
    user.guest ? 1 : 0,
    LIVE_MINUTES_A_DAY.guests * 60,
    SHORTEST,
    user.guest ? 3 : 12,
    budget.address,
    LIVE_MINUTES_A_DAY.address * 60 * testScale(),
  ];
}

/** Sets seconds aside, or doesn't. One statement, so two calls can't take the same ones. */
async function reserve(db: D1Database, user: Learner, talkId: string, budget: Budget) {
  return db
    .prepare(
      `INSERT INTO live_call (id, user_id, talk_id, guest, period, started_at, seconds, address)
       SELECT ?13, ?3, ?14, ?7, ?4, ?15, seconds, ?11 FROM (${room})
       RETURNING id, seconds`,
    )
    .bind(...budgetArgs(user, budget), crypto.randomUUID(), talkId, new Date().toISOString())
    .first<{ id: string; seconds: number }>();
}

/* ── starting and settling ─────────────────────────────────────────────── */

export async function goLive(
  db: D1Database,
  user: Learner,
  talkId: string,
  timezone: string,
  /** own: the scene is made from what the learner told us. */
  { own, ...options }: Omit<CallOptions, "seconds"> & { own: boolean },
): Promise<LiveAnswer> {
  const calls = vapi();
  if (!calls || !runsAsCall(options.scene)) return { url: null, reason: "off" };
  // One call at a time. An earlier one, left behind by a reload, has to give back its minutes first
  await settleUser(db, user.id);
  const budget = await budgetOf(db, user, timezone);
  let reserved = await reserve(db, user, talkId, budget);
  if (!reserved) {
    const left = budget.limit - ((await usedBy(db, user.id, budget.period)) ?? 0);
    const reason = left < SHORTEST ? "used" : "busy";
    if (reason === "busy") {
      // Calls that were started and never joined hold on to their minutes until the hourly run
      await settle(db, "started_at < ?", new Date(Date.now() - 60_000).toISOString(), false);
      reserved = await reserve(db, user, talkId, budget);
    }
    if (!reserved) {
      capture("live call refused", { reason });
      return { url: null, reason };
    }
  }
  try {
    const { id, url } = await calls.start(
      assistantFor({ ...options, seconds: reserved.seconds }),
      own ||
        // Whom they live with is about them, too
        options.scene.category === LOVE ||
        options.words.length > 0 ||
        options.before !== "" ||
        options.turns.length > 0,
    );
    const note = () =>
      db.prepare("UPDATE live_call SET vapi_id = ? WHERE id = ?").bind(id, reserved.id).run();
    // Without this note nobody would count the call or delete it at Vapi. If it can't be
    // written, the browser never gets the address either, and the call ends by itself.
    await note().catch(note);
    return { url, seconds: reserved.seconds, asides: asidesFor(options.scene) };
  } catch (error) {
    // Out of credit, too many calls at once, or Vapi is down. The conversation goes on without it
    console.error("Live call failed to start", error);
    await db.prepare("DELETE FROM live_call WHERE id = ?").bind(reserved.id).run();
    capture("live call refused", { reason: "failed" });
    return { url: null, reason: "busy" };
  }
}

interface OpenCall {
  id: string;
  user_id: string | null;
  vapi_id: string | null;
  started_at: string;
}

/**
 * Writes down how long the open calls matching `where` really were, and deletes them at Vapi.
 * hangUp: ends those still going on. Otherwise they're left alone.
 */
async function settle(db: D1Database, where: string, value: string, hangUp = true): Promise<void> {
  const calls = vapi();
  if (!calls) return;
  // A few calls that keep failing must not block all later ones.
  const { results } = await db
    .prepare(
      `SELECT id, user_id, vapi_id, started_at FROM live_call WHERE settled_at IS NULL AND ${where} ORDER BY RANDOM() LIMIT 20`,
    )
    .bind(value)
    .all<OpenCall>();
  await Promise.all(
    results.map((call) =>
      settleOne(db, calls, call, hangUp).catch((error: unknown) =>
        // Still open in the table, so the hourly run tries again
        console.error("Live call not settled yet", error),
      ),
    ),
  );
}

async function settleOne(
  db: D1Database,
  calls: NonNullable<ReturnType<typeof vapi>>,
  call: OpenCall,
  hangUp: boolean,
) {
  const close = (change: string, ...values: unknown[]) =>
    db
      .prepare(`UPDATE live_call SET settled_at = ?, ${change} WHERE id = ?`)
      .bind(new Date().toISOString(), ...values, call.id)
      .run();
  if (!call.vapi_id) {
    // Being started this very moment, unless it's been a while: then it never was
    if (Date.now() - Date.parse(call.started_at) > 60_000) await close("seconds = ?", 0);
    return;
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    const found = await calls.find(call.vapi_id);
    if (!found) {
      // Nothing left to ask about: what was set aside counts as used
      await close("cost = cost");
      return;
    }
    if (found.ended) {
      await calls.forget(call.vapi_id, found.assistantId);
      // Even an unanswered call can be billed. Allow up to 12 cents a minute.
      const seconds = Math.max(found.seconds, Math.ceil((found.cost * 60) / 0.12));
      await close("seconds = ?, cost = ?", seconds, found.cost);
      capture("live call ended", { seconds, cost: found.cost });
      return;
    }
    if (!hangUp) return;
    if (attempt === 0 && found.controlUrl) await calls.hangUp(found.controlUrl);
    await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
  }
  throw new Error("The call is still running");
}

export const settleUser = (db: D1Database, userId: string) => settle(db, "user_id = ?", userId);

export const settleTalk = (db: D1Database, talkId: string) => settle(db, "talk_id = ?", talkId);

/** Calls whose browser vanished. No call lasts longer than LONGEST, so older ones are over. */
export async function settleOld(db: D1Database, now = Date.now()) {
  const before = new Date(now - (LONGEST + 120) * 1000).toISOString();
  await settle(db, "started_at < ?", before);
  await vapi()?.sweep(before);
}
