/**
 * Applies the SQL files in /migrations to D1, once per Worker instance, on
 * the first request that needs the database.
 *
 * Why at runtime: `cf deploy` doesn't run migrations, and Workers Builds,
 * Previews (one shared database) and local dev would each need their
 * own step. Bundling the files and applying them here means every
 * environment migrates itself.
 *
 * It uses the same `d1_migrations` table as `cf d1 migrations apply`, so the
 * CLI shows the same history and can apply files by hand if ever needed.
 * Each file runs as one D1 batch, which is a transaction: it applies fully
 * or not at all.
 */
const files = import.meta.glob<string>("../../../migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

export const MIGRATIONS = Object.entries(files)
  .map(([path, sql]) => ({ name: path.slice(path.lastIndexOf("/") + 1), sql }))
  .sort((a, b) => a.name.localeCompare(b.name));

let migrated = false;

/**
 * Resolves once the schema is current; after that, free for the life of the
 * Worker instance. Requests that arrive together may each apply migrations,
 * which is safe. Sharing one in-flight promise between them is not: a promise
 * can only settle in the request that created it, so if that request ended
 * early, every later request in the instance would fail.
 */
export async function ensureMigrated(db: D1Database): Promise<void> {
  if (migrated) return;
  await applyMigrations(db);
  migrated = true;
}

async function applyMigrations(db: D1Database) {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)",
    )
    .run();
  const { results } = await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>();
  const applied = new Set(results.map((row) => row.name));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.name)) continue;
    const statements = splitStatements(migration.sql).map((sql) => db.prepare(sql));
    const record = db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(migration.name);
    try {
      await db.batch([...statements, record]);
      console.log(`Applied migration ${migration.name}`);
    } catch (error) {
      // Another instance may have applied it at the same moment; that's fine.
      const done = await db
        .prepare("SELECT 1 FROM d1_migrations WHERE name = ?")
        .bind(migration.name)
        .first();
      if (!done) {
        throw new Error(`Migration ${migration.name} failed`, { cause: error });
      }
    }
  }
}

/**
 * Splits a SQL file into statements on semicolons outside quotes and
 * comments. CREATE TRIGGER bodies (BEGIN … END) stay whole.
 */
export function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let i = 0;
  let inTrigger = false;

  while (i < sql.length) {
    const char = sql[i]!;
    const next = sql[i + 1];

    if (char === "-" && next === "-") {
      const end = sql.indexOf("\n", i);
      i = end === -1 ? sql.length : end + 1;
      continue;
    }
    if (char === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 2;
      continue;
    }
    if (char === "'" || char === '"' || char === "`") {
      const end = closingQuote(sql, i, char);
      current += sql.slice(i, end);
      i = end;
      continue;
    }
    if (char === ";") {
      if (!inTrigger && /^\s*CREATE\s+(TEMP\s+|TEMPORARY\s+)?TRIGGER\b/i.test(current)) {
        inTrigger = true;
      }
      if (inTrigger && !/\bEND\s*$/i.test(current)) {
        current += char;
        i += 1;
        continue;
      }
      if (current.trim()) statements.push(current.trim());
      current = "";
      inTrigger = false;
      i += 1;
      continue;
    }
    current += char;
    i += 1;
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

/** Index just past the quote that closes the one at `start` ('' escapes a quote). */
function closingQuote(sql: string, start: number, quote: string): number {
  let i = start + 1;
  while (i < sql.length) {
    if (sql[i] === quote) {
      if (sql[i + 1] === quote) {
        i += 2;
        continue;
      }
      return i + 1;
    }
    i += 1;
  }
  return sql.length;
}
