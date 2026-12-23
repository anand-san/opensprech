#!/usr/bin/env node
// Streams production logs: requests, console output and errors.
//   npm run logs
// Sign-in codes show up here while EMAIL_FROM is empty.
import { deployment } from "./lib/deployment.mjs";
import { cf } from "./lib/project.mjs";

const result = cf(
  ["observability", "tail", "--worker", deployment.APP_NAME, ...process.argv.slice(2)],
  {
    inherit: true,
  },
);
process.exitCode = result.ok ? 0 : 1;
