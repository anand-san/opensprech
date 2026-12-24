/**
 * What differs between two copies of OpenSprech: names, IDs and the models it uses.
 * They're in deployment.json, which git ignores, or in the environment variable
 * DEPLOYMENT as JSON, for builds elsewhere. What's missing there comes from
 * deployment.example.json. None of it is secret; secrets are in .dev.vars and
 * on the Worker. docs/setup.md explains each one.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = (name) => new URL(`../../${name}`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name), "utf8"));

function own() {
  if (process.env.DEPLOYMENT) return JSON.parse(process.env.DEPLOYMENT);
  return existsSync(file("deployment.json")) ? read("deployment.json") : {};
}

export const deployment = { ...read("deployment.example.json"), ...own() };

/** Changes one setting in deployment.json, and creates the file if needed. */
export function saveSetting(name, value) {
  deployment[name] = value;
  writeFileSync(file("deployment.json"), `${JSON.stringify(deployment, null, 2)}\n`);
}
