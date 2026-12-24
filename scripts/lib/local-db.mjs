/** The dev server's own database, for scripts that need what no route lets them write. */
import { globSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import { root } from "./project.mjs";

export function localDatabase() {
  const [file] = globSync(`${root}/.cloudflare/state/v3/d1/**/*.sqlite`).filter(
    (path) => !path.endsWith("metadata.sqlite"),
  );
  if (!file) throw new Error("No local database yet. Run `npm run dev` and open the app once.");
  // The server writes to this file as well
  return new DatabaseSync(file, { timeout: 5000 });
}
