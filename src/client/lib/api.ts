/**
 * Calls to the Worker's /api. Every call goes through `request`, which turns
 * the API's error shape into an `ApiRequestError` with a message fit to show.
 */
import type {
  AddCardsInput,
  Appointment,
  AppointmentInput,
  ApiError,
  AppConfig,
  Billing,
  Card,
  ComingUp,
  DrillResultInput,
  DueCards,
  ExamAttempt,
  ExamsResponse,
  Help,
  GoLiveInput,
  LearningPlan,
  Letter,
  LetterReply,
  LiveAnswer,
  LiveTurnsInput,
  FeedbackInput,
  OutcomeInput,
  Pace,
  PlanChange,
  PlanInput,
  Profile,
  ProfileInput,
  Progress,
  SceneCard,
  SpeechCheck,
  StartTalkInput,
  Talk,
  TalkSummary,
  Today,
  Translation,
  TurnEvent,
  WentInput,
  WordEntry,
} from "@/shared/api.ts";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The server won't ever take this, however often it's sent. */
export function isRefused(error: unknown): boolean {
  return (
    isDeaf(error) ||
    isEnoughToday(error) ||
    (error instanceof ApiRequestError &&
      error.status >= 400 &&
      error.status < 500 &&
      ![401, 408, 429].includes(error.status))
  );
}

/** The server answers, but takes nothing from them right now. Later it may. */
export function isLimited(error: unknown): boolean {
  return error instanceof ApiRequestError && [401, 429].includes(error.status) && !isRefused(error);
}

const isEnoughToday = (error: unknown): boolean =>
  error instanceof ApiRequestError && error.code === "too_many_calls";

/** Nobody can listen any more today. Typing still works. */
export function isDeaf(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === "speech_exhausted";
}

/** The plan is used up: the way on is an account or Plus, not trying again. */
export function isLimit(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.code === "plan_limit" || error.code === "guest_limit")
  );
}

/** Something to show, whatever went wrong. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message;
  return "That didn't work. Check your connection and try again.";
}

const json = (method: "POST" | "PATCH" | "PUT", input: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(input),
});
const post = (input: unknown = {}) => json("POST", input);
const patch = (input: unknown) => json("PATCH", input);
const blob = (body: Blob): RequestInit => ({
  method: "POST",
  headers: { "content-type": body.type },
  body,
});
const remove: RequestInit = { method: "DELETE" };

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`/api${path}`, init);
  if (!response.ok) {
    const error = ((await response.json().catch(() => null)) as ApiError | null)?.error;
    throw new ApiRequestError(
      response.status,
      error?.code ?? "http_error",
      error?.message ?? "Something went wrong. Please try again.",
    );
  }
  return response;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await send(path, init);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** What a learner's turn is made of. */
export type TurnInput =
  | { kind: "start" }
  | { kind: "silence" }
  /** `more`: nobody has to reply. */
  | { kind: "text"; text: string; more?: boolean }
  | { kind: "sound"; wav: Blob; thinking: number | null; more: boolean };

/** Sends a turn and hands over the answer as it's being written. */
export async function* sendTurn(
  talkId: string,
  input: TurnInput,
  /** `again`: it may have arrived already. By its `id` the server can tell. */
  { signal, again, id }: { signal?: AbortSignal; again?: boolean; id?: string } = {},
): AsyncGenerator<TurnEvent> {
  const query = new URLSearchParams();
  if (id) query.set("id", id);
  if (again) query.set("again", "1");
  let init = post();
  if (input.kind === "start" || input.kind === "silence") query.set(input.kind, "1");
  if (input.kind === "text") init = post({ text: input.text });
  if (input.kind === "sound") {
    init = blob(input.wav);
    if (input.thinking !== null) query.set("thinking", input.thinking.toFixed(1));
  }
  if ("more" in input && input.more) query.set("more", "1");
  const response = await send(`/talks/${talkId}/turn?${query}`, {
    ...init,
    signal: signal ?? null,
  });
  if (!response.body) return;
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data: ")) yield JSON.parse(line.slice(6)) as TurnEvent;
      }
    }
  } finally {
    // Whoever stops listening doesn't need the rest of the answer
    reader.cancel().catch(() => {});
  }
}

export type Grade = "again" | "hard" | "good" | "easy";

export const api = {
  config: () => request<AppConfig>("/config"),
  billing: () => request<Billing>("/billing"),
  refreshBilling: () => request<Billing>("/billing/refresh", { method: "POST" }),

  today: () => request<Today>("/today"),
  profile: () => request<Profile>("/profile"),
  saveProfile: (input: ProfileInput) => request<Profile>("/profile", patch(input)),
  /** Three conversations for what's coming up. Made again, what's done stays done. */
  makePlan: (input: PlanInput) => request<LearningPlan>("/plan", json("PUT", input)),
  changePlan: (input: PlanChange) => request<LearningPlan>("/plan", patch(input)),
  nextPlan: () => request<LearningPlan>("/plan/next", post()),
  removePlan: () => request<void>("/plan", remove),
  progress: () => request<Progress>("/progress"),
  exportAll: () => request<unknown>("/export"),

  scenes: () => request<{ scenes: SceneCard[] }>("/scenes"),
  talks: () => request<{ talks: TalkSummary[] }>("/talks"),
  talk: (id: string) => request<Talk>(`/talks/${id}`),
  startTalk: (input: StartTalkInput) => request<Talk>("/talks", post(input)),
  help: (id: string) => request<Help>(`/talks/${id}/help`, post()),
  setPace: (id: string, pace: Pace) => request<void>(`/talks/${id}`, patch({ pace })),
  translateTalk: (id: string) => request<Translation>(`/talks/${id}/translate`, post()),
  /** What there is to do, before it starts. */
  translateBriefing: (id: string) =>
    request<Translation>(`/talks/${id}/translate?briefing`, post()),
  goLive: (id: string, input: GoLiveInput) => request<LiveAnswer>(`/talks/${id}/live`, post(input)),
  saveTurns: (id: string, turns: LiveTurnsInput["turns"]) =>
    request<void>(`/talks/${id}/turns`, json("PUT", { turns })),
  /** A sentence of a live call that the line lost. "": nobody said anything. */
  listenAgain: async (id: string, wav: Blob) =>
    (await request<{ text: string }>(`/talks/${id}/listen`, blob(wav))).text,
  finishTalk: (id: string) => request<Talk>(`/talks/${id}/finish`, post()),
  /** "I didn't say that", or taking that back. */
  dismiss: (id: string, wrong: string, undo = false) =>
    request<Talk>(`/talks/${id}/corrections`, post({ wrong, undo })),
  /** "I did say that": words we took for misheard. */
  didSay: (id: string, heard: string) => request<Talk>(`/talks/${id}/misheard`, post({ heard })),
  deleteTalk: (id: string) => request<void>(`/talks/${id}`, remove),
  appointment: (id: string) => request<ComingUp>(`/appointments/${id}`),
  setAppointment: (input: AppointmentInput) =>
    request<Appointment>("/appointments", json("PUT", input)),
  saveWent: (id: string, input: WentInput) =>
    request<void>(`/appointments/${id}/outcome`, json("PUT", input)),

  cards: () => request<{ cards: Card[] }>("/cards"),
  dueCards: () => request<DueCards>("/cards/due"),
  addCards: (input: AddCardsInput) =>
    request<{ added: number; skipped: number }>("/cards", post(input)),
  reviewCard: (id: string, grade: Grade) =>
    request<{ card: Card }>(`/cards/${id}/review`, post({ grade })),
  editCard: (id: string, input: { front?: string; back?: string; example?: string }) =>
    request<{ card: Card }>(`/cards/${id}`, patch(input)),
  cardMeaning: (id: string) => request<Translation>(`/cards/${id}/meaning`, post()),
  deleteCard: (id: string) => request<void>(`/cards/${id}`, remove),

  lookup: (word: string, sentence?: string) =>
    request<WordEntry>("/words/lookup", post({ word, sentence })),
  checkSpeech: (target: string, wav: Blob) =>
    request<SpeechCheck>("/speech/check", {
      ...blob(wav),
      headers: { "content-type": wav.type, "x-sentence": encodeURIComponent(target) },
    }),
  saveDrill: (input: DrillResultInput) => request<void>("/training", post(input)),

  exams: () => request<ExamsResponse>("/exams"),
  attempt: (id: string) => request<ExamAttempt>(`/exams/attempts/${id}`),
  submitWriting: (input: { examId: string; partId: string; promptId: string; text: string }) =>
    request<ExamAttempt>("/exams/writing", post(input)),
  saveOutcome: (input: OutcomeInput) => request<void>("/exams/outcome", post(input)),

  letters: () => request<{ letters: Letter[] }>("/letters"),
  letter: (id: string) => request<Letter>(`/letters/${id}`),
  explainLetter: (input: string | Blob) =>
    request<Letter>("/letters", typeof input === "string" ? post({ text: input }) : blob(input)),
  setLetterDone: (id: string, done: boolean) => request<Letter>(`/letters/${id}`, patch({ done })),
  draftReply: (id: string, intent: string) =>
    request<LetterReply>(`/letters/${id}/reply`, post({ intent })),
  deleteLetter: (id: string) => request<void>(`/letters/${id}`, remove),

  sendFeedback: (input: FeedbackInput) => request<void>("/feedback", post(input)),
};
