#!/usr/bin/env node
// Creates .dev.vars from .dev.vars.example with a random BETTER_AUTH_SECRET,
// unless it exists already. Runs before `npm run dev`.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { randomSecret, root } from "./lib/project.mjs";

const path = join(root, ".dev.vars");
if (!existsSync(path)) {
  const vars = readFileSync(join(root, ".dev.vars.example"), "utf8").replace(
    /^BETTER_AUTH_SECRET=.*$/m,
    `BETTER_AUTH_SECRET=${randomSecret()}`,
  );
  writeFileSync(path, vars, { mode: 0o600, flag: "wx" });
  console.log("Created .dev.vars with a random BETTER_AUTH_SECRET.");
}
