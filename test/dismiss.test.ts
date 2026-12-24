import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

import type { Card, Talk } from "@/shared/api.ts";
import { correctedLine } from "@/shared/german/corrected.ts";

import { api, post, signedInUser } from "./helpers.ts";

const LINE = "Guten Tag, ich rufe an, weil meine Heizung ist kaputt seit drei Tage.";
const DATIVE = "seit drei Tage";
/** Not "kaputt ist seit drei Tagen", which is what the two corrections add up to. */
const BOTH = "Guten Tag, ich rufe an, weil meine Heizung seit drei Tagen kaputt ist.";

async function reviewed(headers: Headers) {
  const start = { kind: "scene", sceneId: "hausverwaltung-heizung-kalt", pace: "patient" };
  const { id } = await (await api("/api/talks", post(start, headers))).json<Talk>();
  await (await api(`/api/talks/${id}/turn?start`, post({}, headers))).text();
  await (await api(`/api/talks/${id}/turn`, post({ text: LINE }, headers))).text();
  await api(`/api/talks/${id}/finish`, post({}, headers));
  return id;
}

const dismiss = (id: string, headers: Headers, wrong: string, undo = false) =>
  api(`/api/talks/${id}/corrections`, post({ wrong, undo }, headers));
const mistakes = async (headers: Headers) =>
  (await (await api("/api/cards", { headers })).json<{ cards: Card[] }>()).cards.filter(
    (card) => card.kind === "mistake",
  );
const count = (userId: string, topic: string) =>
  env.DB.prepare("SELECT mistakes FROM topic_progress WHERE user_id = ? AND topic = ?")
    .bind(userId, topic)
    .first<number>("mistakes");

describe("I didn't say that", () => {
  it("takes the correction, its part of the card and the count back, and puts them back", async () => {
    const { user, headers } = await signedInUser();
    const id = await reviewed(headers);
    expect((await mistakes(headers)).map((c) => [c.wrong, c.front])).toEqual([[LINE, BOTH]]);
    expect(await count(user.id, "dativ")).toBe(1);

    const talk = await (await dismiss(id, headers, DATIVE)).json<Talk>();
    expect(talk.review!.corrections.map((c) => c.wrong)).not.toContain(DATIVE);
    // Misheard, so they said it right: no card may teach it the way it was heard
    expect((await mistakes(headers)).map((c) => [c.wrong, c.front])).toEqual([
      [LINE.replace("Tage.", "Tagen."), BOTH],
    ]);
    expect(await count(user.id, "dativ")).toBe(0);
    expect((await dismiss(id, headers, DATIVE)).status).toBe(404);

    // It stays away after a reload, until it's taken back
    const stored = await (await api(`/api/talks/${id}`, { headers })).json<Talk>();
    expect(stored.review).toEqual(talk.review);
    const back = await (await dismiss(id, headers, DATIVE, true)).json<Talk>();
    expect(back.review!.corrections.map((c) => c.wrong)).toContain(DATIVE);
    expect((await mistakes(headers)).map((c) => [c.wrong, c.front])).toEqual([[LINE, BOTH]]);
    expect(await count(user.id, "dativ")).toBe(1);
  });

  it("changes nothing when it can't change everything", async () => {
    const { user, headers } = await signedInUser();
    const id = await reviewed(headers);
    const before = await mistakes(headers);
    const both = await Promise.all([dismiss(id, headers, DATIVE), dismiss(id, headers, DATIVE)]);
    expect(both.map((r) => r.status).filter((s) => s === 200)).toHaveLength(1);
    expect(await count(user.id, "dativ")).toBe(0);
    await dismiss(id, headers, DATIVE, true);
    expect((await mistakes(headers)).map((c) => c.wrong)).toEqual(before.map((c) => c.wrong));
  });

  it("leaves a card alone that has been practised", async () => {
    const { headers } = await signedInUser();
    const id = await reviewed(headers);
    const [card] = await mistakes(headers);
    await api(`/api/cards/${card!.id}/review`, post({ grade: "good" }, headers));
    expect((await dismiss(id, headers, DATIVE)).status).toBe(200);
    expect(await mistakes(headers)).toContainEqual(expect.objectContaining({ id: card!.id }));
  });

  it("is only for the person who said it", async () => {
    const { headers } = await signedInUser();
    const id = await reviewed(headers);
    const other = await signedInUser();
    expect((await dismiss(id, other.headers, DATIVE)).status).toBe(404);
    expect((await dismiss(id, new Headers(), DATIVE)).status).toBe(401);
    expect((await dismiss(id, headers, "")).status).toBe(400);
    expect((await dismiss(id, headers, "nie gesagt")).status).toBe(404);
    expect(await mistakes(headers)).toHaveLength(1);
  });
});

it("corrects a whole line", () => {
  const fix = (wrong: string, right: string) => ({
    wrong,
    right,
    topic: "dativ" as const,
    why: "",
    weight: "small" as const,
  });
  const line = "Ich wohne seit drei Tage hier. Ich habe kein Schlüssel!";
  expect(
    correctedLine(line, [
      fix("kein Schlüssel", "keinen Schlüssel."),
      fix("drei Tage", "drei Tagen"),
    ]),
  ).toBe("Ich wohne seit drei Tagen hier. Ich habe keinen Schlüssel!");
  expect(correctedLine(line, [fix("nicht da", "da")])).toBe(line);
});
