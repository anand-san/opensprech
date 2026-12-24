import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vite-plus/test";

import {
  type CustomerState,
  forgetCustomer,
  getBilling,
  saveCustomerState,
} from "@/worker/lib/billing.ts";
import { ensureMigrated, splitStatements } from "@/worker/lib/migrations.ts";
import { approved, keepReal, shareWords, wasMissing, withItsArticle } from "@/worker/lib/review.ts";

import { signedInUser } from "./helpers.ts";

describe("splitStatements", () => {
  it("splits on semicolons outside strings and comments", () => {
    const sql = `
      -- a comment; with a semicolon
      CREATE TABLE a (x TEXT DEFAULT 'x;y');
      /* block; comment */
      INSERT INTO a VALUES ('it''s; fine');
    `;
    expect(splitStatements(sql)).toEqual([
      "CREATE TABLE a (x TEXT DEFAULT 'x;y')",
      "INSERT INTO a VALUES ('it''s; fine')",
    ]);
  });

  it("keeps trigger bodies whole", () => {
    const sql = `CREATE TRIGGER t AFTER INSERT ON a BEGIN
      UPDATE a SET x = 'y';
      DELETE FROM a WHERE x = 'z';
    END;
    SELECT 1;`;
    const statements = splitStatements(sql);
    expect(statements).toHaveLength(2);
    expect(statements[0]).toMatch(/^CREATE TRIGGER[\s\S]*END$/);
  });
});

describe("billing state from Polar", () => {
  const state = (userId: string, productId?: string): CustomerState => ({
    external_id: userId,
    active_subscriptions: productId
      ? [
          {
            id: "sub_1",
            status: "active",
            product_id: productId,
            current_period_end: "2027-01-01T00:00:00Z",
            cancel_at_period_end: false,
          },
        ]
      : [],
  });

  it("is free without a subscription to a known product", async () => {
    await ensureMigrated(env.DB);
    const { user } = await signedInUser();
    await saveCustomerState(env.DB, state(user.id, "unknown-product"), "2026-01-01T00:00:00Z");
    expect((await getBilling(env.DB, user.id)).plan).toBe("free");
  });

  it("maps an active subscription to its plan", async () => {
    const { user } = await signedInUser();
    await saveCustomerState(env.DB, state(user.id, "prod_test_plus"), "2026-01-01T00:00:00Z");
    expect(await getBilling(env.DB, user.id)).toMatchObject({ plan: "plus", status: "active" });

    // Cancelled and ended: Polar's next state has no active subscription.
    await saveCustomerState(env.DB, state(user.id), "2026-02-01T00:00:00Z");
    expect((await getBilling(env.DB, user.id)).plan).toBe("free");
  });

  it("never lets an older state overwrite a newer one", async () => {
    const { user } = await signedInUser();
    await saveCustomerState(env.DB, state(user.id), "2026-01-02T00:00:00Z");
    await env.DB.prepare("UPDATE billing SET plan = 'plus' WHERE user_id = ?").bind(user.id).run();
    await saveCustomerState(env.DB, state(user.id), "2026-01-01T00:00:00Z");
    expect((await getBilling(env.DB, user.id)).plan).toBe("plus");
  });

  it("has nothing to store once the account is gone", async () => {
    await saveCustomerState(env.DB, state("deleted-user"), "2026-01-01T00:00:00Z");
    expect((await getBilling(env.DB, "deleted-user")).status).toBeNull();
  });

  it("ends the subscription before the account goes, or says that it couldn't", async () => {
    const asked: string[] = [];
    let status = 204;
    const fetching = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const request = new Request(input as RequestInfo, init);
      asked.push(`${request.method} ${request.url}`);
      return status === 204
        ? new Response(null, { status })
        : Response.json({ error: "x", detail: "x" }, { status });
    });
    await forgetCustomer("u1");
    expect(asked).toEqual([
      "DELETE https://sandbox-api.polar.sh/v1/customers/external/u1?anonymize=true",
    ]);
    // Never paid for anything
    status = 404;
    await forgetCustomer("u1");
    status = 403;
    await expect(forgetCustomer("u1")).rejects.toThrow();
    fetching.mockRestore();
  });
});

describe("the second opinion on a review", () => {
  const correction = (wrong: string) => ({
    wrong,
    right: `${wrong}!`,
    topic: "dativ" as const,
    why: "Rule.",
    weight: "small" as const,
  });
  it("keeps only what it clearly agrees with", () => {
    const { corrections, native } = approved(
      [correction("a"), correction("b"), correction("c"), correction("d")],
      [
        { said: "x", better: "y", why: "" },
        { said: "u", better: "v", why: "" },
      ],
      {
        corrections: [
          { id: 0, reason: "", verdict: "mistake" },
          { id: 1, reason: "", verdict: "fine" },
          { id: 2, reason: "", verdict: "unsure" },
        ],
        tips: [
          { id: 0, reason: "", verdict: "same" },
          { id: 1, reason: "", verdict: "better" },
        ],
      },
    );
    // "d" got no verdict, so it stays out too
    expect(corrections.map((c) => c.wrong)).toEqual(["a"]);
    expect(native.map((n) => n.said)).toEqual(["u"]);
  });
  it("sees when two quotes are about the same words", () => {
    expect(shareWords("ein Termin mit der Techniker", "Ich brauche ein Termin")).toBe(true);
    expect(shareWords("seit drei Tage", "drei Brötchen")).toBe(false);
  });
});

describe("corrections about words the machine may have lost", () => {
  const kept = (line: string, wrong: string, right: string) =>
    keepReal([{ wrong, right, why: "", topic: "articles", weight: "small" }], [line]).length > 0;

  it("lets a word go that would have been said during a pause", () => {
    expect(kept("In. Lindenstraße 12.", "In Lindenstraße 12", "In der Lindenstraße 12")).toBe(
      false,
    );
  });

  it("keeps everything else", () => {
    for (const [line, wrong, right] of [
      ["Ich wohne in Lindenstraße 12.", "in Lindenstraße 12", "in der Lindenstraße 12"],
      ["Ich habe. Gegangen nach Hause.", "Ich habe gegangen", "Ich bin gegangen"],
      ["Guten Tag. Ich habe Termin.", "Ich habe Termin", "Ich habe einen Termin"],
      ["Weil ich. Arbeite bis acht.", "Weil ich arbeite bis acht", "Weil ich bis acht arbeite"],
    ] as const) {
      expect(kept(line, wrong, right), line).toBe(true);
    }
  });
});

describe("words to keep", () => {
  it("puts an article right that its own example gives away", () => {
    const fixed = (de: string, example: string) => withItsArticle({ de, example }).de;
    expect(fixed("der Zimtschnecke", "Eine Zimtschnecke und einen Kaffee, bitte.")).toBe(
      "die Zimtschnecke",
    );
    expect(fixed("das Rechnung", "Ich habe eine hohe Rechnung bekommen.")).toBe("die Rechnung");
    expect(fixed("der Kaffee", "Eine Tasse Kaffee, bitte.")).toBe("der Kaffee");
    expect(fixed("der Kaffee", "Ich nehme einen Kaffee.")).toBe("der Kaffee");
    expect(fixed("die Rechnung", "Eine Rechnung, bitte.")).toBe("die Rechnung");
    expect(fixed("Bescheid geben", "Gib mir eine Bescheid.")).toBe("Bescheid geben");
  });

  it("notices when somebody was missing even an easy one", () => {
    const missing = (de: string, meaning: string, line: string, wrong = "", right = "") =>
      wasMissing({ de, meaning }, wrong ? [{ wrong, right }] : [], [line]);
    expect(missing("der Regenschirm", "umbrella", "Wie sagt man umbrella auf Deutsch?")).toBe(true);
    expect(missing("der Schlüssel", "key", "Meine keys sind weg.")).toBe(false);
    expect(
      missing("der Schlüssel", "key", "Meine keys sind weg.", "Meine keys", "Meine Schlüssel"),
    ).toBe(true);
    expect(missing("der Hund", "dog", "Ich habe der Hund.", "der Hund", "den Hund")).toBe(false);
    expect(missing("der Name", "name", "Mein Name ist Kim.")).toBe(false);
    expect(missing("der Mann", "man, husband", "Wie sagt man das?")).toBe(false);
  });
});
