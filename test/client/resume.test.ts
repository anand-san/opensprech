import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vite-plus/test";

import { api } from "@/client/lib/api.ts";
import { talkQuery } from "@/client/lib/queries.ts";
import { activeTalkQuery } from "@/client/routes/TalkPage.tsx";
import type { Talk } from "@/shared/api.ts";

it("refreshes even a recently cached talk before resuming", async () => {
  const client = new QueryClient();
  const cached = { id: "resume", status: "active", turns: [] } as unknown as Talk;
  client.setQueryData(talkQuery(cached.id).queryKey, cached);
  const fresh = Promise.withResolvers<Talk>();
  const load = vi.spyOn(api, "talk").mockReturnValue(fresh.promise);
  const observer = new QueryObserver(client, activeTalkQuery(cached.id));
  const unsubscribe = observer.subscribe(() => {});
  try {
    expect(load).toHaveBeenCalledWith(cached.id);
    expect(observer.getCurrentResult().isFetchedAfterMount).toBe(false);
    const turns: Talk["turns"] = [{ position: 0, role: "learner", text: "Hallo!" }];
    fresh.resolve({ ...cached, turns });
    await vi.waitFor(() => expect(observer.getCurrentResult().isFetchedAfterMount).toBe(true));
    expect(observer.getCurrentResult().data?.turns).toEqual(turns);
  } finally {
    load.mockRestore();
    unsubscribe();
    client.clear();
  }
});
