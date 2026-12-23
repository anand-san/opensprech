#!/usr/bin/env node
// npm run db -- [--local | --preview] "<SQL>" (defaults to production).
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { deployment } from "./lib/deployment.mjs";
import { cfOrExit, root } from "./lib/project.mjs";

const args = process.argv.slice(2);
const target = args[0]?.startsWith("--") ? args.shift() : undefined;
const sql = args[0];
if (args.length !== 1 || !sql?.trim() || (target && !["--preview", "--local"].includes(target))) {
  console.error('Usage: npm run db -- [--local | --preview] "<SQL>"');
  process.exit(1);
}

if (target === "--local") {
  // Only inspect this checkout's dev database. Never fall back to a deployed one.
  const dir = join(root, ".cloudflare/state/v3/d1/miniflare-D1DatabaseObject");
  const files = existsSync(dir)
    ? readdirSync(dir).filter((name) => name.endsWith(".sqlite") && name !== "metadata.sqlite")
    : [];
  if (files.length !== 1) {
    console.error(
      files.length
        ? "Multiple local D1 databases found. Choose the file directly in " + dir
        : "No local D1 database. Start npm run dev and open the app first.",
    );
    process.exit(1);
  }
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(dir, files[0]), { readOnly: true });
  try {
    console.log(JSON.stringify(db.prepare(sql).all(), null, 2));
  } finally {
    db.close();
  }
} else {
  const preview = target === "--preview";
  const app = deployment.APP_NAME;
  let id = preview ? deployment.PREVIEW_DATABASE_ID : undefined;
  if (!id) {
    const name = preview ? `${app}-preview` : app;
    const databases = cfOrExit(["d1", "list"], "list D1 databases").json ?? [];
    id = databases.find((db) => db.name === name)?.uuid;
    if (!id) {
      console.error(`No database named ${name}. Deploy first (npm run provision).`);
      process.exit(1);
    }
  }

  const result = cfOrExit(["d1", "query", id, "--sql", sql], "run the query");
  const rows = (Array.isArray(result.json) ? result.json : [result.json]).flatMap(
    (statement) => statement?.results ?? [],
  );
  console.log(JSON.stringify(rows, null, 2));
}
