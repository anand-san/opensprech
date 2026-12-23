/**
 * Live calls: a conversation as a real call with a natural voice, run by Vapi.
 *
 * They cost money by the second. So a call reserves its longest possible length
 * before it starts, in one statement, and gives back what it didn't use when it's
 * settled: its real length is written down and Vapi's copy of it is deleted.
 */
import type { LiveAnswer, Allowance, Level, Pace, Person } from "@/shared/api.ts";
import { GUEST_LIVE_MINUTES, LIVE_MINUTES_A_DAY, PLANS } from "@/shared/plans.ts";

import { getBilling } from "./billing.ts";
import { localDay } from "./learner.ts";
import { capture } from "./posthog.ts";
import type { Scene } from "./scenes.ts";
import { ASIDES, livePrompt, quietPrompt, talkPrompt } from "./talk-prompt.ts";
import { type Assistant, vapi } from "./vapi.ts";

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
  turns: { role: "learner" | "partner"; text: string }[];
  /** Seconds of silence before it's the character's turn. */
  patience: number;
  rate: number;
  seconds: number;
}

/**
 * How long a pause may last, by what was said before it. The first that fits counts:
 * a question or "Ja." gets its answer at once, "ich möchte …" gets time.
 */
const FINISHED =
  "^((ja|nein|nee|doch|okay|ok|genau|gut|danke|bitte|gerne?|stimmt|richtig|klar|alles|natürlich|vielen dank|sehr gerne?|sehr gut|wie bitte)[\\s,.!?]*)+$|\\?\\s*$";
const UNFINISHED =
  "(^|\\s)(und|oder|aber|weil|dass|denn|wenn|ob|also|äh|ähm|hm|für|von|im|am|in|zur|zum|beim|ohne|dem|ein|eine|einen|einem|einer|mein|meine|meinen|meinem|meiner|kein|keine|keinen|sehr|(ich|wir) (möchten?|haben?|hab|bin|sind|will|wollen|kann|können|muss|müssen|brauchen?|war|waren)|(und|aber|weil|dass|wenn|ob) (ich|wir|er|sie|es|du|das)|es gibt|hier (ist|spricht)|heiße|name ist)[\\s.,…]*$";
const anyCase = [{ type: "ignore-case" as const, enabled: true }];

/** Everything Vapi needs to know. The settings come from a few dozen real calls with learners. */
export function assistantFor(options: CallOptions): Assistant {
  const { scene, person, pace, level, words, turns, patience, rate, seconds } = options;
  const voice = VOICES[person.gender];
  const speed = between(0.7, rate * (pace === "patient" ? 0.92 : 1), 1.3);
  const quietAfter = pace === "patient" ? 25 : 15;
  return {
    name: "Moin",
    // Azure keeps "weil meine Heizung ist kaputt" as it was said. Others dropped halting answers.
    transcriber: { provider: "azure", language: "de-DE" },
    model: {
      provider: "openai",
      // Newer than the package's list of models
      model: "gpt-6.1-terra" as "gpt-5.6-terra",
      reasoningEffort: "none",
      serviceTier: "fast",
      messages: [
        {
          role: "system",
          content: livePrompt(talkPrompt(scene, person, pace, level, words), turns.length > 0),
        },
        ...turns.map((turn) => ({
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
    ],
    // Vapi filters noise unless told not to, and took quiet or foreign-sounding words for noise
    backgroundSpeechDenoisingPlan: { smartDenoisingPlan: { enabled: false } },
    startSpeakingPlan: {
      waitSeconds: 0.4,
      smartEndpointingPlan: { provider: "vapi" },
      // Whoever says themselves when they're done (patience 4) isn't answered at a pause
      ...(patience < 4 && {
        customEndpointingRules: [
          { type: "customer", regex: FINISHED, regexOptions: anyCase, timeoutSeconds: 0.3 },
          {
            type: "customer",
            regex: UNFINISHED,
            regexOptions: anyCase,
            timeoutSeconds: between(1.5, patience + 1, 5),
          },
          // Numbers come in pieces: "0176 … 555 … 0123"
          {
            type: "both",
            assistantRegex: "nummer|geburtsdatum|iban|buchstabier",
            assistantRegexOptions: anyCase,
            customerRegex: "\\d[\\s.,]*$",
            customerRegexOptions: anyCase,
            timeoutSeconds: between(1.2, patience + 0.5, 4),
          },
        ],
      }),
      // Azure puts a full stop at every pause, so the first of these is the one that counts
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
        do: [{ type: "say", prompt: quietPrompt(person) }],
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
  period: string;
  /** Seconds in this period. */
  limit: number;
}

async function budgetOf(db: D1Database, user: Learner, timezone: string): Promise<Budget> {
  if (user.guest) return { period: "guest", limit: GUEST_LIVE_MINUTES * 60 };
  const [{ plan }, own] = await Promise.all([
    getBilling(db, user.id),
    db
      .prepare("SELECT live_minutes FROM profile WHERE user_id = ?")
      .bind(user.id)
      .first<number | null>("live_minutes"),
  ]);
  return {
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
  const { period, limit } = await budgetOf(db, user, timezone);
  const left = Math.min(LONGEST, limit - ((await usedBy(db, user.id, period)) ?? 0));
  return left < SHORTEST ? 0 : Math.floor(left / 60);
}

/** Sets seconds aside, or doesn't. One statement, so two calls can't take the same ones. */
async function reserve(
  db: D1Database,
  user: Learner,
  talkId: string,
  { period, limit }: Budget,
): Promise<{ id: string; seconds: number } | null> {
  const now = new Date();
  const yesterday = new Date(now.getTime() - 86_400_000).toISOString();
  const spent = (where: string) =>
    `(SELECT COALESCE(SUM(seconds), 0) FROM live_call WHERE ${where})`;
  return db
    .prepare(
      `INSERT INTO live_call (id, user_id, talk_id, guest, period, started_at, seconds)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, room FROM (
         SELECT MIN(
           ?7,
           ?8 - ${spent("user_id = ?2 AND period = ?5")},
           ?9 - ${spent("started_at > ?11")},
           CASE WHEN ?4 = 1 THEN ?10 - ${spent("guest = 1 AND started_at > ?11")} ELSE ?7 END
         ) AS room
       ) WHERE room >= ?12
       RETURNING id, seconds`,
    )
    .bind(
      crypto.randomUUID(),
      user.id,
      talkId,
      user.guest ? 1 : 0,
      period,
      now.toISOString(),
      LONGEST,
      limit,
      LIVE_MINUTES_A_DAY.all * 60,
      LIVE_MINUTES_A_DAY.guests * 60,
      yesterday,
      SHORTEST,
    )
    .first<{ id: string; seconds: number }>();
}

/* ── starting and settling ─────────────────────────────────────────────── */

export async function goLive(
  db: D1Database,
  user: Learner,
  talkId: string,
  timezone: string,
  options: Omit<CallOptions, "seconds">,
): Promise<LiveAnswer> {
  const calls = vapi();
  if (!calls || !runsAsCall(options.scene)) return { url: null, reason: "off" };
  // One call at a time. An earlier one, left behind by a reload, has to give back its minutes first
  await settle(db, "user_id = ?", user.id);
  const budget = await budgetOf(db, user, timezone);
  const reserved = await reserve(db, user, talkId, budget);
  if (!reserved) {
    const left = budget.limit - ((await usedBy(db, user.id, budget.period)) ?? 0);
    const reason = left < SHORTEST ? "used" : "busy";
    capture("live call refused", user.id, { reason });
    return { url: null, reason };
  }
  try {
    const { id, url } = await calls.start(assistantFor({ ...options, seconds: reserved.seconds }));
    await db.prepare("UPDATE live_call SET vapi_id = ? WHERE id = ?").bind(id, reserved.id).run();
    return { url, seconds: reserved.seconds, asides: ASIDES };
  } catch (error) {
    // Out of credit, too many calls at once, or Vapi is down. The conversation goes on without it
    console.error("Live call failed to start", error);
    await db.prepare("DELETE FROM live_call WHERE id = ?").bind(reserved.id).run();
    capture("live call refused", user.id, { reason: "failed" });
    return { url: null, reason: "busy" };
  }
}

interface OpenCall {
  id: string;
  user_id: string | null;
  vapi_id: string | null;
  started_at: string;
}

/** Writes down how long the open calls matching `where` really were, and deletes them at Vapi. */
async function settle(db: D1Database, where: string, value: string): Promise<void> {
  const calls = vapi();
  if (!calls) return;
  const { results } = await db
    .prepare(
      `SELECT id, user_id, vapi_id, started_at FROM live_call WHERE settled_at IS NULL AND ${where} ORDER BY started_at LIMIT 20`,
    )
    .bind(value)
    .all<OpenCall>();
  await Promise.all(
    results.map((call) =>
      settleOne(db, calls, call).catch((error: unknown) =>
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
      await close("cost = ?", null);
      return;
    }
    if (found.ended) {
      await calls.forget(call.vapi_id);
      await close("seconds = ?, cost = ?", found.seconds, found.cost);
      if (call.user_id) {
        capture("live call ended", call.user_id, { seconds: found.seconds, cost: found.cost });
      }
      return;
    }
    if (attempt === 0 && found.controlUrl) await calls.hangUp(found.controlUrl);
    await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
  }
  throw new Error("The call is still running");
}

export const settleTalk = (db: D1Database, talkId: string) => settle(db, "talk_id = ?", talkId);

/** Calls whose browser vanished. No call lasts longer than LONGEST, so older ones are over. */
export const settleOld = (db: D1Database, now = Date.now()) =>
  settle(db, "started_at < ?", new Date(now - (LONGEST + 120) * 1000).toISOString());
