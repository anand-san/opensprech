/**
 * Is "Got it done" fair? Puts finished conversations in front of the real
 * review and compares its verdict with the one a fair teacher would give.
 * Run it after changing the review prompt or a model:
 *
 *   npm run dev              (in another terminal; needs the real AI, not PW_TEST)
 *   npm run verdicts         everything
 *   npm run verdicts -- 3 7  only these
 *
 * When a verdict was unfair, add the conversation to verdicts.json before
 * changing the prompt.
 */
import { readFileSync } from "node:fs";

import { devPort } from "./lib/dev-port.ts";
import { localDatabase } from "./lib/local-db.mjs";

const BASE = process.env.BASE_URL ?? `http://localhost:${devPort()}`;
const root = new URL("..", import.meta.url).pathname;

const only = process.argv.slice(2).map(Number);
const cases = JSON.parse(readFileSync(`${root}scripts/verdicts.json`, "utf8"))
  .map((item, index) => ({ ...item, number: index + 1 }))
  .filter((item) => !only.length || only.includes(item.number));

const send = (body, method = "POST") => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

async function newLearner(index) {
  const email = `verdict-${Date.now()}-${index}@example.com`;
  let cookie = "";
  const call = async (path, init = {}) => {
    const response = await fetch(BASE + path, {
      ...init,
      headers: { origin: BASE, cookie, ...init.headers },
    });
    const set = response.headers.getSetCookie().map((line) => line.split(";")[0]);
    if (set.length) cookie = set.join("; ");
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error?.message ?? `${path}: ${response.status}`);
    return body;
  };
  await call("/api/auth/email-otp/send-verification-otp", send({ email, type: "sign-in" }));
  const { code } = await call(`/api/dev/sign-in-code?email=${email}`);
  await call("/api/auth/sign-in/email-otp", send({ email, otp: code }));
  return call;
}

// A new conversation takes the place of one nobody has said anything in, so everybody has only one
const talks = await Promise.all(
  cases.map(async (item, index) => {
    const call = await newLearner(index);
    await call(
      "/api/profile",
      send({ level: item.level, language: "en", onboarded: true }, "PATCH"),
    );
    const pace = item.level[0] === "A" ? "patient" : "real";
    const { id } = await call("/api/talks", send({ kind: "scene", sceneId: item.scene, pace }));
    return { ...item, call, id };
  }),
);

// Everything at once and before the reviews
const db = localDatabase();
const add = db.prepare(
  "INSERT INTO turn (id, talk_id, position, role, text) VALUES (?, ?, ?, ?, ?)",
);
db.exec("BEGIN IMMEDIATE");
for (const { id, lines } of talks) {
  lines.forEach((line, position) => {
    const [, role, text] = /^(learner|partner): (.*)$/.exec(line);
    add.run(crypto.randomUUID(), id, position, role, text);
  });
}
db.exec("COMMIT");
db.close();

let fair = 0;
await Promise.all(
  talks.map(async ({ call, id, number, scene, want }) => {
    try {
      const { review } = await call(`/api/talks/${id}/finish`, send({}));
      const right = want.includes(review.outcome);
      fair += right;
      console.log(`${right ? "✓" : "✗"} ${number} ${scene}: ${review.outcome}`);
      if (!right) console.log(`    should be ${want.join(" or ")}\n    ${review.summary}`);
    } catch (error) {
      console.log(`! ${number} ${scene}: ${error.message}`);
    }
  }),
);
console.log(`\n${fair} of ${cases.length} verdicts are fair`);
