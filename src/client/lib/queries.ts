import { QueryClient, queryOptions } from "@tanstack/react-query";

import { api, ApiRequestError } from "./api.ts";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A page you were on before shows what it knew at once, and updates itself
      gcTime: 60 * 60_000,
      refetchOnWindowFocus: false,
      // Asking again doesn't make something exist
      retry: (count, error) =>
        count < 1 && !(error instanceof ApiRequestError && error.status < 500),
    },
  },
});

export const configQuery = queryOptions({
  queryKey: ["config"],
  queryFn: api.config,
  staleTime: Number.POSITIVE_INFINITY,
});

export const billingQuery = queryOptions({ queryKey: ["billing"], queryFn: api.billing });
export const todayQuery = queryOptions({ queryKey: ["today"], queryFn: api.today });
export const profileQuery = queryOptions({ queryKey: ["profile"], queryFn: api.profile });
export const progressQuery = queryOptions({ queryKey: ["progress"], queryFn: api.progress });
export const scenesQuery = queryOptions({
  queryKey: ["scenes"],
  queryFn: api.scenes,
  staleTime: 10 * 60_000,
});
export const talksQuery = queryOptions({ queryKey: ["talks"], queryFn: api.talks });
export const talkQuery = (id: string) =>
  queryOptions({ queryKey: ["talks", id], queryFn: () => api.talk(id) });
export const appointmentQuery = (id: string) =>
  queryOptions({ queryKey: ["appointment", id], queryFn: () => api.appointment(id), staleTime: 0 });
export const cardsQuery = queryOptions({ queryKey: ["cards"], queryFn: api.cards });
export const dueQuery = queryOptions({
  queryKey: ["cards", "due"],
  queryFn: api.dueCards,
  staleTime: 0,
});
export const examsQuery = queryOptions({ queryKey: ["exams"], queryFn: api.exams });
export const attemptQuery = (id: string) =>
  queryOptions({ queryKey: ["exams", "attempt", id], queryFn: () => api.attempt(id) });
export const lettersQuery = queryOptions({ queryKey: ["letters"], queryFn: api.letters });
export const letterQuery = (id: string) =>
  queryOptions({ queryKey: ["letters", id], queryFn: () => api.letter(id) });

/** After something was practised: whatever shows counts is out of date. */
export function practised(...also: string[]) {
  for (const key of ["today", "progress", ...also]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}
