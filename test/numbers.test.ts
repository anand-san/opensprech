import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";

import { type Five, fiveLines, fiveSql } from "../scripts/lib/five.mjs";
import { type Plans, plansLines, plansSql } from "../scripts/lib/plans.mjs";
import { guestSession, setPlan, signedInUser } from "./helpers.ts";

const NOW = new Date("2026-12-20T12:00:00.000Z");
const on = (day: string) => `2026-12-${day}T10:00:00.000Z`;

const read = (since: string) => env.DB.prepare(fiveSql(since, NOW)).first<Five>();

async function talk(userId: string, startedAt: string, said = true, review: object | null = null) {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO talk (id, user_id, kind, title, scene, person, pace, status, review, started_at)
     VALUES (?, ?, 'scene', 't', '{}', '{}', 'real', ?, ?, ?)`,
  )
    .bind(id, userId, review ? "done" : "active", review && JSON.stringify(review), startedAt)
    .run();
  await env.DB.prepare(
    "INSERT INTO turn (id, talk_id, position, role, text) VALUES (?, ?, 0, ?, 'Hallo')",
  )
    .bind(crypto.randomUUID(), id, said ? "learner" : "person")
    .run();
}

const call = (userId: string, startedAt: string, seconds: number, cost: number | null) =>
  env.DB.prepare(
    "INSERT INTO live_call (id, user_id, period, started_at, seconds, cost) VALUES (?, ?, '2026-12', ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), userId, startedAt, seconds, cost)
    .run();

beforeAll(async () => {
  const keen = (await signedInUser()).user.id;
  const slow = (await signedInUser()).user.id;
  const looker = (await signedInUser()).user.id;
  await guestSession("192.0.2.77");
  // Back after three days, and again
  await talk(keen, on("12"), true, { corrections: [], dismissed: [{ wrong: "x" }] });
  await talk(keen, on("15"), true, { corrections: [], dismissed: [] });
  await talk(keen, on("16"), true, { corrections: [], misheard: [{ heard: "x" }] });
  // Back after twelve days: too late for number three
  await talk(slow, on("02"), true, { corrections: [] });
  await talk(slow, on("14"));
  // Opened a scene and said nothing
  await talk(looker, on("18"), false);
  await call(keen, on("16"), 29 * 60 + 30, 2.5);
  await call(slow, on("14"), 60, 0.5);
  await call(slow, on("05"), 60, 9);
  await call(looker, on("18"), 30 * 60, null);
  await setPlan(looker, "plus");
});

it("counts people who spoke, came back, cost something and paid", async () => {
  expect(await read(on("10"))).toEqual({
    spoke: 1,
    reviewed: 3,
    dismissed: 1,
    misheard: 1,
    again: 1,
    // Without the call on the 5th
    cost: 3,
    active: 2,
    paying: 1,
    // Whoever pays isn't out of free minutes
    emptied: 1,
  });
  expect(await read(on("01"))).toMatchObject({ spoke: 2, reviewed: 4, again: 1 });
});

it("says it in people, also when nobody was here", () => {
  const none = { spoke: 0, reviewed: 0, dismissed: 0, misheard: 0, again: 0 };
  const text = fiveLines({ ...none, cost: 0, active: 0, paying: 0, emptied: 0 }).join("\n");
  expect(text).toContain("nobody was here");
  expect(text).not.toMatch(/NaN|%/);
});

describe("learning plans", () => {
  const plan = (userId: string, madeAt: string, round: number, felt: string | null) =>
    env.DB.prepare(
      `INSERT INTO learning_plan (user_id, need, ease, round, felt, focus, focus_why, steps, since, made_at, updated_at)
       VALUES (?, 'health', 'freeze', ?, ?, 'modal', 'need', '[]', ?, ?, ?)`,
    )
      .bind(userId, round, felt, madeAt, madeAt, madeAt)
      .run();

  it("counts who made one, who talked and who came back, next to people without", async () => {
    const people = await Promise.all(Array.from({ length: 5 }, () => signedInUser()));
    const [back, once, never, old, late] = people.map(({ user }) => user.id) as [
      string,
      string,
      string,
      string,
      string,
    ];
    await plan(back, on("11"), 2, "right");
    await talk(back, on("12"));
    await talk(back, on("17"));
    await plan(once, on("11"), 1, "hard");
    // Before the plan: that's not what it led to
    await talk(once, on("10"));
    await talk(once, on("13"));
    await plan(never, on("12"), 1, null);
    // Made before the time we look at
    await plan(old, on("03"), 3, "easy");
    await talk(old, on("12"));
    await talk(late, on("11"));
    await talk(late, on("19"));

    const row = await env.DB.prepare(plansSql(on("10"))).first<Plans>();
    expect(row).toEqual({
      made: 3,
      talked: 2,
      again: 1,
      further: 1,
      easy: 0,
      fits: 1,
      hard: 1,
      // "late" was too late. The other one is "keen" from above
      others: 2,
      othersAgain: 1,
    });
    const lines = plansLines(row!)
      .map((line) => line.join(": "))
      .join("\n");
    expect(lines).toContain("a second one within 7 days: 1 of 2");
    expect(lines).toContain("too easy, about right, too hard: 0, 1, 1");
    // What it's for is nobody's business
    expect(plansSql(on("10"))).not.toMatch(/need|ease/);
  });
});
