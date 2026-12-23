/**
 * Fails when Better Auth needs tables or columns that no migration creates,
 * for example after adding a plugin. The failure message holds the SQL;
 * `npm run db:auth-migration` writes it to a new migration file for you.
 */
import { getMigrations } from "better-auth/db/migration";
import { env } from "cloudflare:workers";
import { expect, it } from "vite-plus/test";

import { authOptions } from "@/worker/lib/auth.ts";
import { ensureMigrated } from "@/worker/lib/migrations.ts";
import { loadSecrets } from "@/worker/lib/secrets.ts";

it("has a migration for every table and column Better Auth uses", async () => {
  await ensureMigrated(env.DB);
  await loadSecrets();
  const { toBeCreated, toBeAdded, compileMigrations } = await getMigrations(authOptions());
  const missing = [...toBeCreated, ...toBeAdded];
  if (missing.length > 0) {
    const sql = await compileMigrations();
    expect.fail(
      `Better Auth's schema is ahead of migrations/. Run \`npm run db:auth-migration\`.\n<<<SQL\n${sql}\nSQL>>>`,
    );
  }
});
