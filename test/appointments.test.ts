import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

import type { Talk, Today } from "@/shared/api.ts";

import { api, guestSession, post, setPlan, signedInUser } from "./helpers.ts";

const REHEARSAL = {
  kind: "rehearsal",
  situation: "I have to call my insurance because of water damage in the kitchen.",
  mode: "outgoing-call",
  pace: "patient",
};
const start = (headers: Headers, input: object = REHEARSAL) =>
  api("/api/talks", post(input, headers));
const json = async <T>(response: Response | Promise<Response>) => {
  const answer = await response;
  expect(answer.ok, `HTTP ${answer.status}`).toBe(true);
  return (await answer.json()) as T;
};
const today = (headers: Headers) => json<Today>(api("/api/today", { headers }));

/** A rehearsal, spoken and reviewed. */
async function rehearsed(headers: Headers, input: object = REHEARSAL) {
  const talk = await json<Talk>(start(headers, input));
  const said = "Guten Tag, ich rufe an, weil meine Küche ist nass.";
  await (await api(`/api/talks/${talk.id}/turn`, post({ text: said }, headers))).text();
  return json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
}

describe("rehearsing it again", () => {
  it("is the same scene with the same person, and nobody writes it anew", async () => {
    const { user, headers } = await signedInUser();
    await setPlan(user.id, "plus");
    const first = await rehearsed(headers);
    // The scripted model would call it something else
    await env.DB.prepare(
      "UPDATE talk SET scene = json_set(scene, '$.title', 'Mein Wasserschaden')",
    ).run();
    const again = await json<Talk>(start(headers, { kind: "again", talkId: first.id }));
    expect(again).toMatchObject({
      kind: "rehearsal",
      status: "active",
      turns: [],
      person: first.person,
      pace: "patient",
      briefing: { ...first.briefing, title: "Mein Wasserschaden" },
    });
    expect(again.id).not.toBe(first.id);
    const pace = await api(`/api/talks/${again.id}`, {
      ...post({ pace: "real" }, headers),
      method: "PATCH",
    });
    expect(pace.status).toBe(204);
  });

  it("counts as a conversation, and stops at the plan's limit", async () => {
    const { headers } = await signedInUser();
    const first = await rehearsed(headers);
    const once = { kind: "again", talkId: first.id };
    // Looked at and left again: that one doesn't count
    await start(headers, once);
    await rehearsed(headers, once);
    expect((await today(headers)).allowance.talk.used).toBe(2);
    await rehearsed(headers, once);
    const refused = await start(headers, once);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: "plan_limit" } });
  });

  it("asks a guest for an account after the one conversation", async () => {
    const guest = await guestSession("198.51.100.81");
    const first = await rehearsed(guest);
    const refused = await start(guest, { kind: "again", talkId: first.id });
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: "guest_limit" } });
  });

  it("only works with one's own rehearsals", async () => {
    const mine = await signedInUser();
    const other = await signedInUser();
    const first = await rehearsed(mine.headers);
    const scene = await json<Talk>(
      start(mine.headers, { kind: "scene", sceneId: "baeckerei-morgens", pace: "real" }),
    );
    const again = (talkId: string, headers: Headers) => start(headers, { kind: "again", talkId });
    expect((await again(first.id, other.headers)).status).toBe(404);
    expect((await again(scene.id, mine.headers)).status).toBe(404);
    expect((await again("", mine.headers)).status).toBe(400);
    expect((await again(first.id, new Headers())).status).toBe(401);
    expect((await today(other.headers)).allowance.talk.used).toBe(0);
  });
});
