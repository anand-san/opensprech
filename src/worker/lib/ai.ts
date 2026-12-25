/**
 * Every model call, with one PostHog `$ai_generation` event per call so
 * tokens and latency show up in PostHog AI Observability.
 *
 * AI_MODEL at AI_BASE_URL (deployment.json) does all of it, from talking to
 * reading letters. If that's not set or doesn't answer, BACKUP_MODEL on
 * Workers AI does the job, within the free daily allowance (10,000 neurons).
 * Once that's gone calls fail; they never cost money.
 *
 * Conversations and letters are private, so Cloudflare's gateway keeps no log
 * of them and analytics never gets the text. Which model answers is the
 * operator's business: logs, events and errors only say "custom".
 */
import { env } from "cloudflare:workers";
import { z } from "zod";

import { endpoint } from "./ai-endpoint.ts";
import { fakeReply, fakeStructured, fakeTranscript } from "./ai-fake.ts";
import { HttpError } from "./errors.ts";
import { countSound } from "./plans.ts";
import { NOBODY, posthog } from "./posthog.ts";
import { secret } from "./secrets.ts";

/** Finds as many mistakes as AI_MODEL, but gives worse tips (December 2026). With thinking on it takes over a minute. */
const BACKUP_MODEL = "@cf/google/gemma-4-26b-a4b-it";
/** Keeps learners' mistakes in the transcript instead of tidying them up. */
const SPEECH_MODEL = "@cf/openai/whisper-large-v3-turbo";
/** What AI_MODEL is called in logs and events. */
const CUSTOM = "custom";
const hasCustom = () => Boolean(env.AI_BASE_URL && env.AI_MODEL);
/** Workers AI is asked through the gateway every account has, which makes itself on first use. */
const WORKERS_AI_GATEWAY = "default";

export type Part =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface Message {
  role: "system" | "user" | "assistant";
  content: string | Part[];
}

interface Call {
  /** Who the call is for; becomes the PostHog distinct ID. */
  userId: string;
  /** What it's for, such as "talk" or "review". */
  purpose: string;
  messages: Message[];
  maxTokens: number;
  temperature?: number;
  /** Let the model think first, where being right matters more than being quick. */
  careful?: boolean;
}

interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  neurons?: number;
}

interface ChatResult {
  choices?: { message?: { content?: string | null } }[];
  usage?: Usage;
}

/** The e2e tests run against scripted replies, so they need no network and always read the same. */
const fake = () => env.AI_MODE === "fake";

type Run = (
  model: string,
  input: Record<string, unknown>,
  options: AiOptions & { returnRawResponse?: false },
) => Promise<unknown>;

/**
 * More than anybody talks, looks up and asks for in a day. It keeps a script
 * with one account from using up the allowance everybody shares.
 */
export const CALLS_A_DAY = { guest: 80, account: 700, everybody: 10_000 };

/** Counts a model call against the day, and refuses once it's clearly not a person. */
export async function countCall(db: D1Database, userId: string): Promise<void> {
  const total = "SELECT count FROM day_total WHERE kind = 'call' AND day = date('now')";
  const [counted] = await db.batch([
    db
      .prepare(
        `INSERT INTO usage (user_id, kind, period, count)
       SELECT ?1, 'call', date('now'), 1 WHERE COALESCE((${total}), 0) < ?4
       ON CONFLICT (user_id, kind, period) DO UPDATE SET count = count + 1
       WHERE usage.count < CASE (SELECT isAnonymous FROM "user" WHERE id = ?1) WHEN 1 THEN ?2 ELSE ?3 END
       RETURNING count`,
      )
      .bind(userId, CALLS_A_DAY.guest, CALLS_A_DAY.account, CALLS_A_DAY.everybody),
    db.prepare(
      `INSERT INTO day_total (kind, day, count) SELECT 'call', date('now'), 1 WHERE changes() = 1
       ON CONFLICT (kind, day) DO UPDATE SET count = count + 1`,
    ),
  ]);
  if (!counted!.results.length) {
    if (((await db.prepare(total).first<number>("count")) ?? 0) >= CALLS_A_DAY.everybody) {
      console.error("Everybody's model calls for today are used up");
      throw new HttpError(
        429,
        "full_today",
        "So many people are practising that we're full for today. Drills and cards still work.",
      );
    }
    throw new HttpError(429, "too_many_calls", "That was a lot for one day. Carry on tomorrow.");
  }
}

async function run(
  userId: string,
  model: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  await countCall(env.DB, userId);
  // The model list in the generated types lags behind the models that exist
  return (env.AI.run as unknown as Run).call(env.AI, model, input, {
    gateway: {
      id: WORKERS_AI_GATEWAY,
      collectLog: false,
      metadata: { app: env.APP_NAME, environment: env.APP_ENV, userId },
    },
  });
}

/** Longer than this and the backup takes over, so nobody waits forever. */
const ANSWER_WITHIN = { careful: 50_000, quick: 15_000 };
/** Thinking counts as output. */
const ROOM_TO_THINK = 8000;

/** Asks AI_MODEL. What isn't part of OpenAI's API, such as thinking, comes from AI_OPTIONS. */
async function ask(
  call: Call,
  options: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  await countCall(env.DB, call.userId);
  const timeout = AbortSignal.timeout(call.careful ? ANSWER_WITHIN.careful : ANSWER_WITHIN.quick);
  const key = secret("AI_API_KEY");
  const { url, headers, binding } = endpoint(env, key);
  const request: RequestInit = {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: env.AI_MODEL,
      messages: call.messages,
      max_completion_tokens: call.maxTokens + (call.careful ? ROOM_TO_THINK : 0),
      temperature: call.temperature ?? 0.7,
      ...options,
      ...(call.careful ? env.AI_OPTIONS.careful : env.AI_OPTIONS.quick),
    }),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    // Followed, a redirect could take the key and the conversation to another host
    redirect: "manual",
  };
  let response: Response;
  try {
    response = await (binding
      ? (env.AI as unknown as Fetcher).fetch(url, request)
      : fetch(url, request));
  } catch (error) {
    // Its message may hold the address
    throw new Error(`The model can't be reached (${error instanceof Error ? error.name : "?"})`);
  }
  if (!response.ok) {
    // Never the answer itself: some providers repeat what they were sent
    const code = errorCode(await response.text().catch(() => ""));
    throw new Error(
      `The model answered ${response.status} ${key && code.includes(key) ? "" : code}`.trim(),
    );
  }
  return response;
}

/** The answer as JSON. What the parser says about anything else would quote it. */
async function answerOf(response: Response): Promise<ChatResult> {
  try {
    return await response.json();
  } catch (error) {
    throw new Error(
      `The model's answer can't be read (${error instanceof Error ? error.name : "?"})`,
    );
  }
}

/** A provider's own name for what went wrong, such as "rate_limit_exceeded", and nothing longer. */
export function errorCode(body: string): string {
  try {
    const { error } = JSON.parse(body) as { error?: { code?: string | number; type?: string } };
    const code = String(error?.code ?? error?.type ?? "");
    return /^[\w.-]{1,40}$/.test(code) ? code : "";
  } catch {
    return "";
  }
}

/** This model doesn't stick to a JSON schema by itself, so it's part of the instructions. */
function withSchema(messages: Message[], schema: object): Message[] {
  const rule = `\n\nAnswer with JSON only, matching this schema:\n${JSON.stringify(schema)}`;
  const [first, ...rest] = messages;
  // With a photo, the instructions are one part of several
  const content =
    typeof first!.content === "string"
      ? first!.content + rule
      : [...first!.content, { type: "text" as const, text: rule.trim() }];
  return [{ ...first!, content }, ...rest];
}

/** What was asked too often stays refused. Everything else that goes wrong, the backup can do. */
const isRefusal = (error: unknown) => error instanceof HttpError && error.status === 429;

/** The JSON in an answer that may come with thoughts or a code fence around it. */
export function onlyJson(text: string): string {
  const answer = text.replace(/^[\s\S]*<\/think>/, "");
  const start = answer.indexOf("{");
  const end = answer.lastIndexOf("}");
  return start === -1 || end < start ? answer : answer.slice(start, end + 1);
}

function chatInput(call: Call): Record<string, unknown> {
  return {
    messages: call.messages,
    max_completion_tokens: call.maxTokens,
    temperature: call.temperature ?? 0.7,
    chat_template_kwargs: { enable_thinking: false },
  };
}

/** Runs a call, records how it went, and turns the provider's failures into something readable. */
async function measured<T>(
  call: { userId: string; purpose: string; model: string },
  work: () => Promise<{ value: T; usage?: Usage }>,
  signal?: AbortSignal,
): Promise<T> {
  const started = Date.now();
  try {
    const { value, usage } = await work();
    track({ ...call, usage, latency: (Date.now() - started) / 1000 });
    return value;
  } catch (error) {
    // It only lost the race. Nothing went wrong
    if (signal?.aborted) throw error;
    const message = error instanceof Error ? error.message : String(error);
    track({ ...call, latency: (Date.now() - started) / 1000, error: message });
    throw toHttpError(error, message, call.model);
  }
}

function toHttpError(error: unknown, message: string, model: string): unknown {
  if (error instanceof HttpError) return error;
  console.error("Model call failed", message);
  // 4006 is "daily free allocation used up"
  if (/4006|neurons|allocation/i.test(message)) {
    // Replies come from somewhere else, so whoever types can carry on
    if (model === SPEECH_MODEL && hasCustom()) {
      return new HttpError(
        503,
        "speech_exhausted",
        "OpenSprech can't listen any more today. Typing still works, so carry on that way.",
      );
    }
    return new HttpError(
      503,
      "ai_exhausted",
      "Today's capacity for conversations is used up. It's back after midnight UTC. Drills and cards still work.",
    );
  }
  return new HttpError(503, "ai_unavailable", "That didn't come through. Please try again.");
}

/** A reply, word by word. */
export async function streamReply(call: Call): Promise<ReadableStream<string>> {
  if (fake()) return fakeReply(call.messages);
  const started = Date.now();
  const options = { stream: true, stream_options: { include_usage: true } };
  const start = (model: string, open: () => Promise<ReadableStream<Uint8Array>>) =>
    measured({ ...call, model, purpose: `${call.purpose} start` }, async () => ({
      value: await open(),
    }));
  let model = hasCustom() ? CUSTOM : BACKUP_MODEL;
  let stream: ReadableStream<Uint8Array> | undefined;
  if (model === CUSTOM) {
    try {
      stream = await start(model, async () => (await ask(call, options)).body!);
    } catch (error) {
      if (isRefusal(error)) throw error;
      model = BACKUP_MODEL;
    }
  }
  stream ??= await start(
    model,
    async () =>
      (await run(call.userId, BACKUP_MODEL, {
        ...chatInput(call),
        ...options,
      })) as ReadableStream<Uint8Array>,
  );
  let usage: Usage | undefined;
  return stream
    .pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>)
    .pipeThrough(
      parseEvents((event) => {
        if (event.usage) usage = event.usage;
      }),
    )
    .pipeThrough(
      new TransformStream<string, string>({
        flush() {
          track({ ...call, model, usage, latency: (Date.now() - started) / 1000 });
        },
      }),
    );
}

interface StreamEvent {
  choices?: { delta?: { content?: string | null } }[];
  response?: string | null;
  usage?: Usage;
}

/** Server-sent events in, text out. Events can be cut anywhere between chunks. */
export function parseEvents(seen?: (event: StreamEvent) => void): TransformStream<string, string> {
  let buffer = "";
  const read = (line: string, out: TransformStreamDefaultController<string>) => {
    const data = /^data:\s*(.+)$/.exec(line.trim())?.[1];
    if (!data || data === "[DONE]") return;
    let event: StreamEvent;
    try {
      event = JSON.parse(data) as StreamEvent;
    } catch {
      return;
    }
    seen?.(event);
    const text = event.choices?.[0]?.delta?.content ?? event.response;
    if (text) out.enqueue(text);
  };
  return new TransformStream({
    transform(chunk, out) {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) read(line, out);
    },
    flush(out) {
      read(buffer, out);
    },
  });
}

/** Two thirds of the answers that need thinking are there by then. */
const PATIENCE = 8_000;
const TRIES = 3;

/**
 * How long a model thinks varies a lot, up to four times as long for the same
 * question. So when it takes a while, another try races the ones before it.
 */
export function raced<T>(work: (signal: AbortSignal) => Promise<T>, tries = TRIES): Promise<T> {
  return new Promise((resolve, reject) => {
    const running = new Set<AbortController>();
    let next: number | null = null;
    const run = (left: number) => {
      const controller = new AbortController();
      running.add(controller);
      next = left ? setTimeout(() => run(left - 1), PATIENCE) : null;
      work(controller.signal).then(
        (value) => {
          clearTimeout(next);
          running.delete(controller);
          for (const other of running) other.abort();
          resolve(value);
        },
        (error: unknown) => {
          running.delete(controller);
          if (running.size) return;
          clearTimeout(next);
          reject(error as Error);
        },
      );
    };
    run(tries - 1);
  });
}

/**
 * An answer in the shape of a Zod schema. The model is constrained to its JSON
 * schema, and what comes back is checked anyway. Now and then it gets stuck
 * printing line breaks, so each new try is a little less predictable.
 */
export async function structured<T extends z.ZodType>(
  call: Call & { schema: T },
): Promise<z.output<T>> {
  if (fake()) return call.schema.parse(fakeStructured(call.purpose, call.messages));
  const { $schema: _, ...schema } = z.toJSONSchema(call.schema);
  const name = call.purpose.replace(/\W+/g, "_");
  const messages = withQuoteRule(call.messages);
  const ways = [
    ...(hasCustom() ? [CUSTOM, CUSTOM] : []),
    BACKUP_MODEL,
    BACKUP_MODEL,
    BACKUP_MODEL,
  ].slice(0, 3);
  // Racing included, so that one hard question can't use up a day's worth
  let left = TRIES;
  for (const [attempt, model] of ways.entries()) {
    if (model !== BACKUP_MODEL && left === 0) continue;
    const now = { ...call, messages, temperature: (call.temperature ?? 0.2) + attempt * 0.25 };
    const answer = async (signal?: AbortSignal) => {
      if (model !== BACKUP_MODEL) left--;
      const text = await measured(
        { ...call, model },
        async () => {
          const raw = (
            model === BACKUP_MODEL
              ? await run(call.userId, model, {
                  ...chatInput(now),
                  response_format: {
                    type: "json_schema",
                    json_schema: { name, schema, strict: true },
                  },
                })
              : await answerOf(
                  await ask(
                    { ...now, messages: withSchema(messages, schema) },
                    { response_format: { type: "json_object" } },
                    signal,
                  ),
                )
          ) as ChatResult & { result?: ChatResult };
          const result = raw.result ?? raw;
          return { value: result.choices?.[0]?.message?.content ?? "", usage: result.usage };
        },
        signal,
      );
      return call.schema.parse(JSON.parse(repaired(onlyJson(text))));
    };
    try {
      return await (call.careful && model !== BACKUP_MODEL ? raced(answer, left) : answer());
    } catch (error) {
      if (isRefusal(error) || (model === BACKUP_MODEL && error instanceof HttpError)) throw error;
    }
  }
  console.error(`Model answered "${call.purpose}" in the wrong shape three times`);
  throw new HttpError(503, "ai_unavailable", "That didn't come through. Please try again.");
}

/**
 * A double quote ends a JSON string. In French or Polish the model likes to
 * write "mit" that way, and the explanation stops in front of it.
 */
export function withQuoteRule(messages: Message[]): Message[] {
  return messages.map((message, i) =>
    i === 0 && message.role === "system" && typeof message.content === "string"
      ? {
          ...message,
          content: `${message.content}\n\nWhen you quote a word inside a text, in any language, write it in single quotes: 'mit'. Never use double quotes inside a text.`,
        }
      : message,
  );
}

/**
 * The model sometimes slips an extra "n" in after a line break, so a letter
 * reads "Liebe Anna,\n\nn wie geht's". No line in any language starts that way.
 */
export function repaired(json: string): string {
  return json.replace(/((?:\\n)+)n (?=\p{L})/gu, "$1");
}

export interface Transcript {
  text: string;
  /** Seconds from the first word to the last. */
  seconds: number;
}

interface WhisperResult {
  text?: string;
  segments?: {
    text?: string;
    no_speech_prob?: number;
    avg_logprob?: number;
    words?: { start?: number; end?: number }[];
  }[];
}

/**
 * What Whisper writes when it hears silence or noise: subtitle credits from the
 * videos it was trained on.
 */
const PHANTOM =
  /^(untertitel(ung)?\b.*|vielen dank( fürs zuschauen| für die aufmerksamkeit)?|copyright.*|amara\.org.*|tschüss?|das war'?s\.?)[.!\s]*$/i;

/** Nothing louder than the hiss of a microphone. Every fourth sample is enough to tell. */
export function isSilent(wav: ArrayBuffer): boolean {
  const samples = new Int16Array(wav, 44);
  for (let i = 0; i < samples.length; i += 4) if (Math.abs(samples[i]!) > 80) return false;
  return true;
}

/** German speech to text. An empty text means nobody said anything. */
export async function transcribe(userId: string, wav: ArrayBuffer): Promise<Transcript> {
  await countSound(env.DB, userId, (wav.byteLength - 44) / 32_000);
  if (fake()) return fakeTranscript(wav);
  if (isSilent(wav)) return { text: "", seconds: 0 };
  return measured({ userId, purpose: "transcribe", model: SPEECH_MODEL }, async () => {
    const result = (await run(userId, SPEECH_MODEL, {
      audio: new Uint8Array(wav).toBase64(),
      language: "de",
    })) as WhisperResult & { result?: WhisperResult };
    return { value: readTranscript(result.result ?? result) };
  });
}

export function readTranscript(result: WhisperResult): Transcript {
  const segments = result.segments ?? [];
  const spoken = segments.filter(
    (s) => !((s.no_speech_prob ?? 0) > 0.6 && (s.avg_logprob ?? 0) < -0.7),
  );
  const text = (segments.length ? spoken.map((s) => s.text ?? "").join(" ") : (result.text ?? ""))
    .replace(/\s+/g, " ")
    .trim();
  const words = spoken.flatMap((s) => s.words ?? []);
  const seconds = Math.max(0, (words.at(-1)?.end ?? 0) - (words[0]?.start ?? 0));
  // A real "Vielen Dank" is short but clear; a phantom one comes with a poor score
  const doubtful = segments.some(
    (s) => (s.no_speech_prob ?? 0) > 0.25 || (s.avg_logprob ?? 0) < -0.8,
  );
  if (!/\p{L}/u.test(text) || (PHANTOM.test(text) && doubtful)) return { text: "", seconds: 0 };
  return { text, seconds };
}

function track(call: {
  userId: string;
  purpose: string;
  model: string;
  usage?: Usage;
  latency: number;
  error?: string;
}) {
  // On this machine only: what took how long
  if (env.APP_ENV === "development") {
    console.info(`AI ${call.purpose}: ${call.latency.toFixed(1)} s, ${call.model}`);
  }
  posthog()?.captureAi({
    distinctId: NOBODY.distinctId,
    event: "$ai_generation",
    properties: {
      ...NOBODY.properties,
      environment: env.APP_ENV,
      purpose: call.purpose,
      neurons: call.usage?.neurons,
      $ai_trace_id: crypto.randomUUID(),
      $ai_provider: call.model === CUSTOM ? CUSTOM : "cloudflare-workers-ai",
      $ai_model: call.model,
      $ai_input_tokens: call.usage?.prompt_tokens,
      $ai_output_tokens: call.usage?.completion_tokens,
      $ai_latency: call.latency,
      $ai_is_error: Boolean(call.error),
      $ai_error: call.error,
    },
  });
}
