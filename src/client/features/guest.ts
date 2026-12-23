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

export function useGuestTalk() {
  const navigate = useNavigate();
  const { data: session } = authClient.useSession();
  const isGuest = session?.user.isAnonymous === true;
  const { data: today } = useQuery({ ...todayQuery, enabled: isGuest });
  const start = useMutation({
    mutationFn: async ({ sceneId, level }: { sceneId: string; level: Level }) => {
      if (!session) {
        const { error } = await authClient.signIn.anonymous();
        if (error) {
          throw new ApiRequestError(
            error.status,
            error.status === 429 ? "guest_limit" : "guest_failed",
            error.status === 429
              ? "This network has reached the guest limit. Sign in for free to keep going."
              : "That didn't start. Try again.",
          );
        }
        const profile = await api.saveProfile({
          level: checkedLevel() ?? level,
          language: guessLanguage(),
          timezone: timezone(),
          onboarded: true,
        });
        queryClient.setQueryData(profileQuery.queryKey, profile);
      }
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
