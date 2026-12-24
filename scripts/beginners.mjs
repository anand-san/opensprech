/**
 * Can a beginner keep up? Plays every A1 (or A2) scene as somebody who understands half
 * of it, and counts what makes people give up: long answers, two questions at
 * once, the same question again and again, no help when they're lost, and a
 * character who doesn't let them go. Run it after changing a prompt or a scene:
 *
 *   npm run dev                       (in another terminal; needs the real AI, not PW_TEST)
 *   npm run beginners                 all scenes, twice
 *   npm run beginners -- cafe pizza   only scenes with that in their name
 *   LEVEL=A2 npm run beginners        the scenes for A2
 *   SHOW=1 npm run beginners          every conversation, not only what went wrong
 */
import { readFileSync } from "node:fs";

import { saysGoodbye } from "../src/shared/german/goodbye.ts";
import { sameQuestion } from "../src/shared/german/question.ts";
import { each, newLearner, send } from "./lib/learner.mjs";

const LEVEL = process.env.LEVEL === "A2" ? "A2" : "A1";
const only = process.argv.slice(2);
const scenes = JSON.parse(
  readFileSync(new URL("../src/worker/content/scenes.json", import.meta.url), "utf8"),
).filter(
  ({ id, level, english }) =>
    level === LEVEL && !english && (!only.length || only.some((part) => id.includes(part))),
);

/** A few words more than the rule are no drama. */
const LONG = LEVEL === "A1" ? 20 : 26;
const LOST = ["Ich verstehe nicht.", "Wie bitte?", "Was heißt das?"];
/** idea: what the app suggests. lost: they didn't get it. aside: they say something else instead. */
const LEARNERS = [
  ["idea", "lost", "lost", "idea", "idea", "lost", "idea", "bye"],
  ["idea", "aside", "aside", "idea", "aside", "idea", "bye"],
];
const ASIDES = ["Ich bin ein bisschen müde.", "Ich lerne Deutsch.", "Heute ist es kalt."];

const words = (text) => text.match(/[\p{L}\d:]+/gu)?.length ?? 0;
/** "Müde? Warum denn?" is one question. */
const questions = (text) =>
  (text.match(/[^.!?]*\?/g) ?? []).filter((question) => words(question) > 2).length;

async function play({ scene, plan, index }) {
  const call = await newLearner(LEVEL, "en", index);
  const start = { kind: "scene", sceneId: scene.id, pace: "patient" };
  const talk = await (await call("/api/talks", send(start))).json();
  if (!talk.id) throw new Error(`${scene.id} didn't start: ${JSON.stringify(talk)}`);
  const read = async () => (await (await call(`/api/talks/${talk.id}`)).json()).turns;
  await (await call(`/api/talks/${talk.id}/turn?start`, send({}))).text();
  let [lost, aside] = [0, 0];
  const steps = [];
  for (const step of plan) {
    let text = scene.register === "du" ? "Danke, tschüss!" : "Danke, auf Wiedersehen!";
    if (step === "lost") text = LOST[lost++ % LOST.length];
    if (step === "aside") text = ASIDES[aside++ % ASIDES.length];
    if (step === "idea") {
      const help = await (await call(`/api/talks/${talk.id}/help`, send({}))).json();
      text = help.ideas?.[0]?.de ?? "Ja, gern.";
    }
    await (await call(`/api/talks/${talk.id}/turn`, send({ text }))).text();
    steps.push(step);
    const last = (await read()).at(-1);
    if (last?.role !== "partner") throw new Error(`${scene.id}: no answer to "${text}"`);
    if (saysGoodbye(last.text)) break;
  }
  return { scene, steps, turns: await read() };
}

/** What a beginner would stumble over, with the sentence it's in. */
function stumbles({ steps, turns }) {
  const found = [];
  const theirs = turns.filter((turn) => turn.role === "partner").map((turn) => turn.text);
  theirs.forEach((text, i) => {
    if (words(text) > LONG) found.push(["long", text]);
    if (steps[i - 1] !== "lost" && questions(text) > 1) found.push(["two questions", text]);
    // Asked again because they were lost is a kindness, not nagging
    const before = theirs
      .slice(Math.max(0, i - 4), i)
      .filter(
        (other, at) => steps[Math.max(0, i - 4) + at - 1] !== "lost" && sameQuestion(other, text),
      );
    if (steps[i - 1] !== "lost" && before.length > 1) found.push(["asked again", text]);
    if (steps[i - 1] === "lost") {
      const last = theirs[i - 1];
      if (text === last) found.push(["only repeated", text]);
      else if (words(text) > Math.max(14, words(last) + 4)) found.push(["harder", text]);
    }
  });
  if (steps.at(-1) === "bye" && !saysGoodbye(theirs.at(-1)))
    found.push(["doesn't let them go", theirs.at(-1)]);
  return found;
}

const talks = await each(
  scenes
    .flatMap((scene) => LEARNERS.map((plan) => ({ scene, plan })))
    .map((item, index) => ({
      ...item,
      index,
    })),
  play,
);
const total = {};
let answers = 0;
let fine = 0;
for (const talk of talks) {
  const found = stumbles(talk);
  answers += talk.turns.filter((turn) => turn.role === "partner").length;
  if (!found.length) fine++;
  if (found.length || process.env.SHOW) {
    console.log(`\n${talk.scene.id}`);
    for (const { role, text } of talk.turns)
      console.log(`   ${role === "learner" ? "  me  " : "them  "}${text}`);
  }
  for (const [what, text] of found) {
    total[what] = (total[what] ?? 0) + 1;
    console.log(`   ${what.toUpperCase()}: ${text}`);
  }
}
console.log(`\nConversations without a stumble: ${fine} of ${talks.length} (${answers} answers).`);
for (const [what, times] of Object.entries(total)) console.log(`   ${what}: ${times}`);
