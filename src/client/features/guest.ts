/** Talking before signing up: a guest account, one conversation, and everything moves along later. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";

import type { Level } from "@/shared/api.ts";
import { LANGUAGES, type LanguageCode } from "@/shared/languages.ts";

import { track } from "../lib/analytics.ts";
import { api, ApiRequestError } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { checkedLevel } from "../lib/check.ts";
import { practised, profileQuery, queryClient, talkQuery, todayQuery } from "../lib/queries.ts";

/** The browser's languages, if one of them is among ours. */
export function guessLanguage(): LanguageCode {
  for (const tag of navigator.languages) {
    const code = tag.slice(0, 2).toLowerCase();
    if (code !== "de" && code in LANGUAGES) return code as LanguageCode;
  }
  return "en";
}

export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Signs somebody in as a guest, without asking them anything. */
async function enter(level = checkedLevel()) {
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
  const { data: session } = authClient.useSession();
  return useMutation({
    mutationFn: async (to: string) => {
      if (!session) await enter(level);
      else if (session.user.isAnonymous && level) await saveLevel(level);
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

export function useGuestTalk() {
  const navigate = useNavigate();
  const { data: session } = authClient.useSession();
  const isGuest = session?.user.isAnonymous === true;
  const { data: today } = useQuery({ ...todayQuery, enabled: isGuest });
  const start = useMutation({
    mutationFn: async ({ sceneId, level }: { sceneId: string; level?: Level }) => {
      if (!session) await enter(level);
      else if (isGuest && level) await saveLevel(level);
      return api.startTalk({ kind: "scene", sceneId, pace: "patient" });
    },
    onSuccess: (talk) => {
      track("guest talk", { scene: talk.sceneId });
      queryClient.setQueryData(talkQuery(talk.id).queryKey, talk);
      practised();
      void navigate(`/talk/${talk.id}`);
    },
  });
  const limit =
    start.error instanceof ApiRequestError && start.error.code === "guest_limit"
      ? start.error.message
      : isGuest && today?.guest && today.allowance.talk.used >= today.allowance.talk.limit
        ? "You've used your guest conversation. Sign in for free to keep going."
        : null;
  return { ...start, isGuest, limit };
}
