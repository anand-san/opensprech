/**
 * The dev server's port, fixed per folder: worktrees running side by side each
 * get their own, so `npm run e2e` never tests another worktree's server. Set
 * PORT to pick one. Used by vite.config.ts and playwright.config.ts, which both
 * run from the project folder.
 */
import { createHash } from "node:crypto";

export function devPort(folder = process.cwd()): number {
  if (process.env.PORT) return Number(process.env.PORT);
  return 5200 + folderOffset(folder);
}

export function inspectorPort(): number {
  return 12000 + folderOffset(process.cwd());
}

function folderOffset(folder: string): number {
  return createHash("sha256").update(folder).digest().readUInt16BE(0) % 800;
}
