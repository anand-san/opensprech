import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vite-plus/test";

import { toWav } from "@/client/voice/wav.ts";
import type { Card, Talk } from "@/shared/api.ts";
import { allowances, useAllowance } from "@/worker/lib/learner.ts";
import { GUEST_BUDGET, GUEST_EXTRAS_A_DAY } from "@/worker/lib/plans.ts";
import { fakeVapi } from "@/worker/lib/vapi.ts";
import { api, guestSession, post, setPlan, signedInUser } from "./helpers.ts";

const scene = { kind: "scene", sceneId: "hausverwaltung-heizung-kalt", pace: "patient" };
const start = (headers: Headers) => api("/api/talks", post(scene, headers));
const add = (headers: Headers, n: number, prefix = "A") =>
  api(
    "/api/cards",
    post({ cards: Array.from({ length: n }, (_, i) => ({ front: prefix + i })) }, headers),
  );
const cards = async (headers: Headers) =>
  ((await (await api("/api/cards", { headers })).json()) as { cards: Card[] }).cards;

describe("guest starts", () => {
  it("counts starts per address even after a guest leaves, across different activities", async () => {
    const ip = "198.51.100.15";
    for (let n = 0; n < GUEST_BUDGET.address; n++) {
      const guest = await guestSession(ip);
      const talk = (await (await start(guest)).json()) as Talk;
      await (await api(`/api/talks/${talk.id}/turn`, post({ text: "Hallo!" }, guest))).text();
      expect((await start(guest)).status).toBe(403);
      expect((await api("/api/auth/delete-anonymous-user", post({}, guest))).status).toBe(200);
    }
    const blocked = await guestSession(ip);
    const email = {
      examId: "dtz",
      partId: "brief",
      promptId: "kurswechsel",
      text: "Ich möchte ab Montag einen Kurs am Abend besuchen. ".repeat(9),
    };
    // Nobody hears that they used something up when it was others
    expect(await (await api("/api/exams/writing", post(email, blocked))).json()).toMatchObject({
      error: { code: "guest_limit", message: expect.stringContaining("Many people") },
    });
    expect((await start(await guestSession("198.51.100.16"))).status).toBe(201);
    await env.DB.prepare("UPDATE starts SET at = unixepoch() - 86401 WHERE kind = 'guest'").run();
    expect((await start(blocked)).status).toBe(201);
  });

  it("lets a guest look at many scenes without using up the network for others", async () => {
    const ip = "198.51.100.17";
    const guest = await guestSession(ip);
    for (let n = 0; n < GUEST_BUDGET.address + 2; n++) {
      expect((await start(guest)).status).toBe(201);
    }
    expect((await start(await guestSession(ip))).status).toBe(201);
  });

  it("gives the last start of the day to only one guest", async () => {
    const first = await guestSession("198.51.100.21");
    const second = await guestSession("198.51.100.22");
    await env.DB.prepare("DELETE FROM starts WHERE kind = 'guest'").run();
    await env.DB.prepare(
      "INSERT INTO starts (kind, address) SELECT 'guest', 'used' FROM json_each(?)",
    )
      .bind(JSON.stringify(Array(GUEST_BUDGET.all - 1).fill(0)))
      .run();
    const results = await Promise.all([start(first), start(second)]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 403]);
    expect((await start((await signedInUser()).headers)).status).toBe(201);
    await env.DB.prepare("DELETE FROM starts WHERE kind = 'guest'").run();
  });

  it("settles a call before deleting a guest with an older session", async () => {
    const headers = await guestSession("198.51.100.23");
    const talk = (await (await start(headers)).json()) as Talk;
    await api(`/api/talks/${talk.id}/live`, post({}, headers));
    await env.DB.prepare(
      "UPDATE session SET createdAt = '2020-01-01' WHERE userId = (SELECT user_id FROM talk WHERE id = ?)",
    )
      .bind(talk.id)
      .run();
    const forget = vi.spyOn(fakeVapi, "forget");
    try {
      expect((await api("/api/auth/delete-anonymous-user", post({}, headers))).status).toBe(200);
      expect(forget).toHaveBeenCalledOnce();
      expect(
        await env.DB.prepare("SELECT id FROM talk WHERE id = ?").bind(talk.id).first(),
      ).toBeNull();
    } finally {
      forget.mockRestore();
    }
  });
});

describe("what guests can do without starting anything", () => {
  it("counts by address, so new guests don't start over", async () => {
    const look = (headers: Headers) => api("/api/words/lookup", post({ word: "Heizung" }, headers));
    const guest = await guestSession("203.0.113.77");
    expect((await look(guest)).status).toBe(200);
    const talk = (await (await start(guest)).json()) as Talk;
    const ideas = () => api(`/api/talks/${talk.id}/help`, post({}, guest));
    const task = () => api(`/api/talks/${talk.id}/translate?briefing`, post({}, guest));
    expect((await ideas()).status).toBe(200);
    expect((await task()).status).toBe(200);
    const { address } = (await env.DB.prepare(
      "SELECT address FROM starts WHERE kind = 'extra'",
    ).first<{
      address: string;
    }>())!;
    await env.DB.prepare(
      `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?2)
       INSERT INTO starts (kind, address) SELECT 'extra', ?1 FROM n`,
    )
      .bind(address, GUEST_EXTRAS_A_DAY)
      .run();
    for (const again of [() => look(guest), ideas, task]) expect((await again()).status).toBe(429);
    expect((await look(await guestSession("203.0.113.77"))).status).toBe(429);
    expect((await look((await signedInUser()).headers)).status).toBe(200);
  });
});

describe("daily limits", () => {
  it("doesn't reset a day's allowance when the learner changes time zones", async () => {
    const { user } = await signedInUser();
    await setPlan(user.id, "plus");
    const take = (day: string) => useAllowance(env.DB, { id: user.id, guest: false }, "talk", day);
    await take("2026-03-01");
    await env.DB.prepare("UPDATE usage SET count = 20 WHERE user_id = ? AND kind = 'talk'")
      .bind(user.id)
      .run();
    await expect(take("2026-03-02")).rejects.toMatchObject({ code: "plan_limit" });
    // The plan page says so too
    const shown = await allowances(env.DB, { id: user.id, guest: false }, "plus", "2026-03-02");
    expect(shown.talk).toMatchObject({ used: 20, limit: 20 });
  });

  it("lets a guest keep 200 cards and still get a review", async () => {
    const headers = await guestSession("198.51.100.25");
    expect((await add(headers, 201)).status).toBe(403);
    expect(await (await add(headers, 200)).json()).toEqual({ added: 200, skipped: 0 });
    expect((await add(headers, 1, "B")).status).toBe(403);
    const talk = (await (await start(headers)).json()) as Talk;
    const turn = await api(`/api/talks/${talk.id}/turn`, {
      method: "POST",
      headers,
      body: toWav(new Float32Array(100)),
    });
    await turn.text();
    const done = await api(`/api/talks/${talk.id}/finish`, post({}, headers));
    expect(((await done.json()) as Talk).review?.corrections.length).toBeGreaterThan(0);
    expect(await cards(headers)).toHaveLength(200);
  });

  it("doesn't count cards that are there already", async () => {
    const headers = await guestSession("198.51.100.26");
    expect((await add(headers, 200)).status).toBe(201);
    expect(await (await add(headers, 200)).json()).toEqual({ added: 0, skipped: 200 });
    expect((await add(headers, 201)).status).toBe(403);
  });

  it("counts only new cards and doesn't refund deletions", async () => {
    const { user, headers } = await signedInUser();
    await env.DB.prepare("INSERT INTO usage VALUES (?, 'card', date('now'), 998)")
      .bind(user.id)
      .run();
    expect((await add(headers, 3)).status).toBe(403);
    expect((await add(headers, 1)).status).toBe(201);
    expect(await (await add(headers, 1)).json()).toEqual({ added: 0, skipped: 1 });
    await Promise.all([add(headers, 1, "B"), add(headers, 1, "C")]);
    const saved = await cards(headers);
    expect(saved).toHaveLength(2);
    await api(`/api/cards/${saved[0]!.id}`, { method: "DELETE", headers });
    expect((await add(headers, 1, "D")).status).toBe(403);
  });
});
