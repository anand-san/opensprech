/** Talking before signing up: a guest account, one conversation, and everything moves along later. */
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router";

import type { Level } from "@/shared/api.ts";
import { LANGUAGES, type LanguageCode } from "@/shared/languages.ts";

import { track } from "../lib/analytics.ts";
import { api, ApiRequestError } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { checkedLevel } from "../lib/check.ts";
import { practised, profileQuery, queryClient, talkQuery } from "../lib/queries.ts";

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
  return useMutation({
    mutationFn: async ({ sceneId, level }: { sceneId: string; level: Level }) => {
      if (!session) {
        const { error } = await authClient.signIn.anonymous();
        if (error) {
          throw new ApiRequestError(
            error.status,
            "guest_failed",
            error.status === 429
              ? "Too many tries from this network. Wait a minute, or create an account."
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
}
