/** Talking before signing up: a guest account, one conversation, and everything moves along later. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";

import type { Level } from "@/shared/api.ts";
import { EXAM_DOOR, EXAM_OF_LEVEL, type ExamTask } from "@/shared/content/doorstep.ts";
import { LANGUAGES, type LanguageCode } from "@/shared/languages.ts";

import { track } from "../lib/analytics.ts";
import { api, ApiRequestError } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { checkedLevel } from "../lib/check.ts";
import { practised, profileQuery, queryClient, talkQuery, todayQuery } from "../lib/queries.ts";
import { settings } from "../lib/settings.ts";
import { PAGES } from "../pages.ts";

/** The browser's languages, if one of them is among ours. */
export function guessLanguage(): LanguageCode {
  for (const tag of navigator.languages) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code !== "de" && code in LANGUAGES) return code as LanguageCode;
  }
  return "en";
}

export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Who's here. A tap can be faster than the page finding out, and a guest account would sign them out. */
export async function sessionNow({
  data,
  error,
  isPending,
}: Pick<ReturnType<typeof authClient.useSession>, "data" | "error" | "isPending">) {
  if (data || !(isPending || error)) return data;
  const now = await authClient.getSession();
  // Not knowing who's here isn't the same as nobody being here
  if (now.error)
    throw new ApiRequestError(now.error.status, "offline", "That didn't start. Try again.");
  return now.data;
}

/** A guest account, without asking them anything. */
export async function becomeGuest() {
  const { error } = await authClient.signIn.anonymous();
  if (error) {
    throw new ApiRequestError(
      error.status,
      error.status === 429 ? "guest_limit" : "guest_failed",
      error.status === 429
        ? "Many people are trying OpenSprech without an account today. Sign in for free and start right away."
        : "That didn't start. Try again.",
    );
  }
}

/** Into the app as a guest. */
export async function enter(level = checkedLevel()) {
  await becomeGuest();
  const profile = await api.saveProfile({
    ...(level && { level }),
    language: guessLanguage(),
    timezone: timezone(),
    onboarded: true,
  });
  queryClient.setQueryData(profileQuery.queryKey, profile);
}

/** Into the app as a guest, to try something other than a conversation. */
export function useGuestVisit(level?: Level) {
  const navigate = useNavigate();
  const known = authClient.useSession();
  return useMutation({
    mutationFn: async (to: string) => {
      const session = await sessionNow(known);
      if (!session) {
        await enter(level);
        // The page hears of the account a moment later. Until then, /app would send them to sign in
        await known.refetch();
      } else if (session.user.isAnonymous && level) await saveLevel(level);
      return to;
    },
    onSuccess: (to) => navigate(to),
  });
}

async function saveLevel(level: Level) {
  const profile = await api.saveProfile({ level });
  queryClient.setQueryData(profileQuery.queryKey, profile);
  practised();
}

/** The exam they're preparing for, else the one for their level. Planning something together at B1 comes up most. */
async function theirExamTask(): Promise<ExamTask> {
  const { examId, level, levelKnown } = await queryClient.fetchQuery(profileQuery);
  return EXAM_DOOR[examId ?? EXAM_OF_LEVEL[levelKnown ? level : "B1"]];
}

type Start = { sceneId: string; level?: Level } | { exam: ExamTask | "theirs" };

/**
 * Starts a conversation or an exam task for whoever is here, with or without
 * an account. Guests have one of each: `limit` and `examLimit` say when it's used.
 */
export function useGuestTalk() {
  const navigate = useNavigate();
  const known = authClient.useSession();
  const isGuest = known.data?.user.isAnonymous === true;
  const { data: today } = useQuery({ ...todayQuery, enabled: isGuest });
  const start = useMutation({
    mutationFn: async (input: Start) => {
      // Has the next page ready by the time the conversation is
      void PAGES.talk().catch(() => {});
      const session = await sessionNow(known);
      const level = "sceneId" in input ? input.level : undefined;
      if (!session) await enter(level);
      else if (session.user.isAnonymous && level) await saveLevel(level);
      if ("sceneId" in input) {
        const { partner } = settings.get();
        return api.startTalk({
          kind: "scene",
          sceneId: input.sceneId,
          pace: "patient",
          ...(partner && { partner }),
        });
      }
      const task = input.exam === "theirs" ? await theirExamTask() : input.exam;
      return api.startTalk({ kind: "exam", ...task });
    },
    onSuccess: (talk) => {
      track("guest talk", { kind: talk.kind, scene: talk.sceneId });
      queryClient.setQueryData(talkQuery(talk.id).queryKey, talk);
      practised();
      void navigate(`/talk/${talk.id}`);
    },
  });
  const refused =
    start.error instanceof ApiRequestError && start.error.code === "guest_limit"
      ? start.error.message
      : null;
  const wantedExam = start.variables !== undefined && "exam" in start.variables;
  const used = (kind: "talk" | "exam") =>
    isGuest && today?.guest && today.allowance[kind].used >= today.allowance[kind].limit;
  const limit =
    (!wantedExam && refused) ||
    (used("talk") ? "You've used your guest conversation. Sign in for free to keep going." : null);
  const examLimit =
    (wantedExam && refused) ||
    (used("exam") ? "You've used your guest exam task. Sign in for free to keep going." : null);
  return { ...start, isGuest, limit, examLimit };
}
