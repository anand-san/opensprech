#!/usr/bin/env node
/**
 * How it's going: the five numbers to watch, then everything else we count, and
 * what people wrote to us. Counts only: no names, no emails, never what was said
 * in a conversation.
 *
 *   npm run numbers              the last 24 hours, production
 *   npm run numbers -- 7         the last 7 days
 *   npm run numbers -- --local   this folder's dev database
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

import { fiveLines, fiveSql } from "./lib/five.mjs";
import { plansLines, plansSql } from "./lib/plans.mjs";
import { root } from "./lib/project.mjs";

const args = process.argv.slice(2);
const target = args.filter((a) => a.startsWith("--"));
const days = Number(args.find((a) => !a.startsWith("--")) ?? 1);
if (!(days > 0)) {
  console.error("Usage: npm run numbers -- [days] [--local | --preview]");
  process.exit(1);
}

const since = new Date(Date.now() - days * 86_400_000).toISOString();
const count = (from) => `(SELECT COUNT(*) FROM ${from})`;
const NUMBERS = {
  "Guests who started (24 h)": count("starts WHERE kind = 'guest' AND at > unixepoch() - 86400"),
  "New accounts": count(
    `"user" WHERE COALESCE(isAnonymous, 0) = 0 AND julianday(createdAt) > julianday('${since}')`,
  ),
  "Accounts in all": count(`"user" WHERE COALESCE(isAnonymous, 0) = 0`),
  "Came back on another day": `(SELECT COUNT(*) FROM (SELECT user_id FROM activity WHERE day >= date('${since}') GROUP BY user_id HAVING COUNT(DISTINCT day) > 1))`,
  "Conversations reviewed": count(`talk WHERE status = 'done' AND started_at > '${since}'`),
  "  got it done": count(
    `talk WHERE json_extract(review, '$.outcome') = 'reached' AND started_at > '${since}'`,
  ),
  "Live calls": count(`live_call WHERE started_at > '${since}'`),
  "Live minutes": `(SELECT ROUND(COALESCE(SUM(seconds), 0) / 60.0, 1) FROM live_call WHERE settled_at IS NOT NULL AND started_at > '${since}')`,
  "  by guests": `(SELECT ROUND(COALESCE(SUM(seconds), 0) / 60.0, 1) FROM live_call WHERE guest = 1 AND settled_at IS NOT NULL AND started_at > '${since}')`,
  "  cost in $": `(SELECT ROUND(COALESCE(SUM(cost), 0), 2) FROM live_call WHERE started_at > '${since}')`,
  "  calls still running": count("live_call WHERE settled_at IS NULL"),
  "Exam tasks": count(`exam_attempt WHERE created_at > '${since}'`),
  Letters: count(`letter WHERE created_at > '${since}'`),
  "Reviews that helped": count(`feedback WHERE helped = 1 AND created_at > '${since}'`),
  "Reviews that didn't": count(`feedback WHERE helped = 0 AND created_at > '${since}'`),
};

function query(sql) {
  const run = spawnSync(process.execPath, [join(root, "scripts/db.mjs"), ...target, sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (run.status !== 0) process.exit(run.status ?? 1);
  return JSON.parse(run.stdout);
}

const print = (name, value) => console.log(`${name.padEnd(46)}${value}`);

console.log(`${days === 1 ? "The last 24 hours" : `The last ${days} days`}\n`);
for (const [name, value] of fiveLines(query(fiveSql(since))[0])) print(name, value);

console.log("\nLearning plans");
for (const [name, value] of plansLines(query(plansSql(since))[0])) print(name, value);

const [row] = query(
  `SELECT ${Object.entries(NUMBERS)
    .map(([, sql], i) => `${sql} AS n${i}`)
    .join(", ")}`,
);
console.log("\nEverything else");
for (const [i, name] of Object.keys(NUMBERS).entries()) print(name, row[`n${i}`]);

const scenes = query(
  `SELECT title, COUNT(*) AS n FROM talk WHERE status = 'done' AND kind = 'scene' AND started_at > '${since}' GROUP BY title ORDER BY n DESC LIMIT 5`,
);
if (scenes.length) console.log("\nMost played");
for (const scene of scenes) console.log(`${String(scene.n).padStart(4)}  ${scene.title}`);

const words = query(
  `SELECT f.created_at, f.helped, f.text, CASE WHEN t.kind = 'scene' THEN t.title WHEN t.id IS NOT NULL THEN 'their own situation' END AS title FROM feedback f LEFT JOIN talk t ON t.id = f.talk_id WHERE f.text <> '' AND f.created_at > '${since}' ORDER BY f.created_at DESC LIMIT 30`,
);
if (words.length) console.log("\nWritten to us");
for (const { created_at: at, text, title } of words) {
  console.log(
    `\n${at.slice(0, 16).replace("T", " ")}  ${title ? `Review of "${title}"` : ""}\n${text}`,
  );
}
