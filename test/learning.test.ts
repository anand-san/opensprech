import { env } from "cloudflare:workers";
import { PLANS } from "@/shared/plans.ts";
import { describe, expect, it, vi } from "vite-plus/test";

import { toWav } from "@/client/voice/wav.ts";
import type {
  Card,
  DueCards,
  ExamAttempt,
  ExamsResponse,
  Letter,
  Profile,
  Progress,
  SpeechCheck,
  Talk,
  TalkSummary,
  Today,
  Translation,
  TurnEvent,
} from "@/shared/api.ts";
import { saysGoodbye } from "@/shared/german/goodbye.ts";
import { checkModelSchema, MAX_TURNS } from "@/shared/schemas.ts";
import * as scripted from "@/worker/lib/ai-fake.ts";
import { addDays, strengthAfter, useAllowance, weekOf } from "@/worker/lib/learner.ts";
import { feminineRole, genderFor } from "@/worker/lib/people.ts";
import { saveReply } from "@/worker/lib/talks.ts";
import { chooseDrill } from "@/worker/routes/learner.ts";

import { api, BASE, guestSession, post, setPlan, signedInUser } from "./helpers.ts";

const json = async <T>(response: Response | Promise<Response>) =>
  (await (await response).json()) as T;
const SCENE = { kind: "scene", sceneId: "hausverwaltung-heizung-kalt", pace: "patient" };

const startTalk = (headers: Headers, body: unknown = SCENE) =>
  json<Talk>(api("/api/talks", post(body, headers)));

async function events(response: Response): Promise<TurnEvent[]> {
  return (await response.text())
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)) as TurnEvent);
}
const say = async (headers: Headers, id: string, text: string) =>
  events(await api(`/api/talks/${id}/turn`, post({ text }, headers)));

/** A "recording": the scripted speech-to-text reads the text after TEXT:. */
function sound(headers: Headers, text: string): RequestInit {
  const merged = new Headers(headers);
  merged.set("content-type", "audio/wav");
  const data = new TextEncoder().encode(`TEXT:${text}`);
  const size = 100 + data.length + (data.length % 2);
  const wav = toWav(new Float32Array(size / 2));
  return { method: "POST", headers: merged, body: new Blob([wav.slice(0, -data.length), data]) };
}

const HEATING = "Guten Tag, ich rufe an, weil meine Heizung ist kaputt seit drei Tage.";

describe("signed out", () => {
  it.each([
    "/api/today",
    "/api/profile",
    "/api/progress",
    "/api/export",
    "/api/scenes",
    "/api/talks",
    "/api/cards",
    "/api/cards/due",
    "/api/exams",
    "/api/letters",
  ])("%s asks for a sign-in", async (path) => {
    expect((await api(path)).status).toBe(401);
  });
  it.each([
    "/api/talks",
    "/api/cards",
    "/api/words/lookup",
    "/api/speech/check",
    "/api/training",
    "/api/exams/writing",
    "/api/letters",
    "/api/feedback",
  ])("POST %s asks for a sign-in", async (path) => {
    expect((await api(path, post({}))).status).toBe(401);
  });
});

describe("a conversation", () => {
  it("runs from hello to review, and its mistakes come back as cards", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    expect(talk).toMatchObject({ kind: "scene", status: "active", turns: [], review: null });
    expect(talk.person.name).toBeTruthy();
    // The surprise stays one
    expect(JSON.stringify(talk)).not.toContain("complication");

    const opening = await events(await api(`/api/talks/${talk.id}/turn?start`, post({}, headers)));
    expect(opening.at(-1)).toEqual({ type: "done", ended: false });
    expect(opening.filter((e) => e.type === "delta").length).toBeGreaterThan(3);

    const answer = await events(
      await api(`/api/talks/${talk.id}/turn?thinking=1.4`, sound(headers, HEATING)),
    );
    expect(answer[0]).toEqual({ type: "heard", text: HEATING });
    await say(headers, talk.id, "Ich habe nicht Zeit am Montag. Geht es heute?");
    const last = await say(headers, talk.id, "Ja, das passt. Vielen Dank!");
    expect(last.at(-1)).toEqual({ type: "done", ended: true });

    const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    expect(done.status).toBe("done");
    expect(done.turns.map((t) => t.role)).toEqual([
      "partner",
      "learner",
      "partner",
      "learner",
      "partner",
      "learner",
      "partner",
    ]);
    // The script's three corrections were all really said
    expect(done.review?.corrections.map((c) => c.topic)).toEqual([
      "verb-last",
      "dativ",
      "negation",
    ]);
    // One thing the script claims was never said, so it's gone
    expect(done.review?.native).toEqual([]);
    expect(done.metrics).toMatchObject({ turns: 3, thinking: 1.4, questions: 1 });

    const { cards } = await json<{ cards: Card[] }>(api("/api/cards", { headers }));
    expect(cards.map((c) => c.kind)).toEqual(["mistake", "mistake"]);
    expect(cards.find((c) => c.topic === "verb-last")).toMatchObject({
      wrong: HEATING,
      front: "Guten Tag, ich rufe an, weil meine Heizung seit drei Tagen kaputt ist.",
    });

    const today = await json<Today>(api("/api/today", { headers }));
    expect(today.drill).toMatchObject({ reason: "mistakes", mistakes: 1 });
    expect(today.cards).toEqual({ due: 2, total: 2, nextDueAt: null });
    expect(today.allowance.talk.nextWeek).toBe(addDays(weekOf(today.day), 7));
    expect(today.week).toHaveLength(7);
    expect(today.week.at(-1)?.counts).toEqual({ talk: 1 });

    const { talks } = await json<{ talks: TalkSummary[] }>(api("/api/talks", { headers }));
    expect(talks).toHaveLength(1);
    expect(talks[0]).toMatchObject({ outcome: "reached", corrections: 3, motif: "radiator" });
  });

  it("lets the learner leave with a goodbye, and doesn't mistake a deadline for one", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const deadline = await say(headers, talk.id, "Ich brauche die Heizung bis morgen.");
    expect(deadline.at(-1)).toEqual({ type: "done", ended: false });
    const first = await say(headers, talk.id, "Bis morgen brauche ich den Ausweis.");
    expect(first.at(-1)).toEqual({ type: "done", ended: false });
    expect(saysGoodbye("Bis dann habe ich Zeit.")).toBe(false);
    expect(saysGoodbye("Bis später!")).toBe(true);
    expect(saysGoodbye("Card, please. Thanks, bye!")).toBe(true);
    expect(saysGoodbye("Bayern ist schön.")).toBe(false);
    expect(saysGoodbye("Vielen Dank für Ihren Anruf, einen schönen Tag noch!")).toBe(true);
    expect(saysGoodbye("Alles klar, schönen Tag noch, Herr Müller!")).toBe(true);
    expect(saysGoodbye("Danke, ich hatte einen schönen Tag.")).toBe(false);
    expect(saysGoodbye("Ein gutes Essen, einen schönen Abend.")).toBe(false);
    const bye = await say(headers, talk.id, "Gut, danke. Auf Wiederhören!");
    expect(bye.at(-1)).toEqual({ type: "done", ended: true });

    expect(saysGoodbye("Okay, dann bis morgen!")).toBe(true);
    expect(saysGoodbye("Ich geh dann mal rüber – bis später!")).toBe(true);
    expect(saysGoodbye("Ach, da kommt sie schon rein – bis später, Ana.")).toBe(true);
    expect(saysGoodbye("Tschüss, Frau Klein.")).toBe(true);
    expect(saysGoodbye("Können Sie das bis später fertig machen?")).toBe(false);
    for (const bye of [
      "Super, dann bis Montag!",
      "Danke, bis nächste Woche!",
      "Vielen Dank und bis Freitag!",
      "Einen schönen Abend noch.",
      "Ihnen auch noch einen schönen Tag!",
      "Ich wünsche Ihnen einen schönen Tag.",
      "Alles klar, dann bis morgen!",
      "Tschüss, bis Samstag!",
      "Hier bitte. Danke und schönen Tag!",
      "Super, dann noch viel Spaß und bis Montag!",
      "Dann bis Freitag, Ana!",
      "Dann bis Samstag um acht vor dem Kino!",
      "Gut, dann bis Montag und vielen Dank.",
      "Vielen Dank! Bis nächste Woche.",
      "Ich wünsche Ihnen ein schönes Wochenende.",
      "Danke, Ihnen auch einen schönen Abend!",
      "Haben Sie noch einen schönen Tag, Frau Klein.",
      "Hab einen schönen Abend!",
      "Und euch einen schönen Urlaub.",
      "Schönes Wochenende!",
      "Dann gute Nacht, Ana.",
    ]) {
      expect(saysGoodbye(bye), bye).toBe(true);
    }
    for (const more of [
      "Danke, ich zahle bis Freitag.",
      "Gut, ich warte bis Montag.",
      "Okay, ich bleibe bis Freitag.",
      "Ich hatte noch einen schönen Abend.",
      "Super, die Frist läuft bis Mittwoch.",
      "Ich habe noch ein schönes Wochenende.",
      "Das steht im Gutachten bis Freitag.",
      "Ich wünsche Ihnen einen schönen Tag?",
      "Bis Montag.",
      "Ich brauche das bis Freitag.",
      "Ich hatte einen schönen Tag.",
      "Danke, geht das bis Montag?",
      "Gut, dann bis Montag habe ich keine Zeit",
      "Also dann bis Freitag muss das fertig sein!",
      "Dann bis Montag bin ich im Urlaub",
      "Dann bis Montag im Büro muss ich das haben",
      "Gestern war ein schöner Abend.",
      "Wir planen ein schönes Wochenende.",
      "Ich freue mich auf einen schönen Abend.",
      "Meine Eltern machen einen schönen Urlaub.",
    ]) {
      expect(saysGoodbye(more), more).toBe(false);
    }
  });

  it("says what was just said, once somebody has said something", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const ask = () => api(`/api/talks/${talk.id}/translate`, post({}, headers));
    expect((await ask()).status).toBe(404);
    await say(headers, talk.id, "Hallo");
    expect(await json(ask())).toEqual({ meaning: expect.stringContaining("heating") });
    const other = await signedInUser();
    expect((await api(`/api/talks/${talk.id}/translate`, post({}, other.headers))).status).toBe(
      404,
    );
  });

  it("builds a conversation around the learner's words and counts the ones they say", async () => {
    const { headers } = await signedInUser();
    const few = await api("/api/talks", post({ kind: "words", pace: "patient" }, headers));
    expect(few.status).toBe(409);
    await api(
      "/api/cards",
      post(
        {
          cards: [
            { front: "der Schaden", back: "damage" },
            { front: "melden", back: "to report" },
            { front: "die Versicherung", back: "insurance" },
          ],
          source: "deck:test",
        },
        headers,
      ),
    );
    const talk = await startTalk(headers, { kind: "words", pace: "patient" });
    expect(talk.kind).toBe("words");
    expect(talk.words.map((w) => w.de).sort((a, b) => a.localeCompare(b))).toEqual([
      "der Schaden",
      "die Versicherung",
      "melden",
    ]);
    expect(talk.words.every((w) => w.used === null)).toBe(true);
    // The scene doesn't give them away as "you might need"
    expect(talk.briefing.keyVocab).toEqual(["die Vertragsnummer"]);

    await say(headers, talk.id, "Guten Tag, ich möchte zwei Schäden an meinem Auto melden.");
    const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    expect(Object.fromEntries(done.words.map((w) => [w.de, w.used]))).toEqual({
      "der Schaden": true,
      melden: true,
      "die Versicherung": false,
    });
    const { cards } = await json<{ cards: Card[] }>(api("/api/cards", { headers }));
    const reps = Object.fromEntries(cards.map((card) => [card.front, card.reps]));
    expect(reps).toMatchObject({ "der Schaden": 1, melden: 1, "die Versicherung": 0 });
  });

  it("doesn't join quotes across learner turns", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    await say(headers, talk.id, "Ich habe nicht …");
    await say(headers, talk.id, "Zeit hätte ich morgen.");
    const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    expect(done.review?.corrections).toEqual([]);
    expect(await json(api("/api/cards", { headers }))).toMatchObject({ cards: [] });
  });

  it.each([1, 2])(
    "keeps the review after %i failed checks and only saves checked corrections",
    async (failures) => {
      const { headers } = await signedInUser();
      const talk = await startTalk(headers);
      await say(headers, talk.id, "Ich habe nicht Zeit.");
      const check = vi.spyOn(checkModelSchema, "parse");
      for (let i = 0; i < failures; i++) {
        check.mockImplementationOnce(() => {
          throw new Error("Check unavailable");
        });
      }
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      try {
        const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
        expect(check).toHaveBeenCalledTimes(2);
        expect(done.review?.summary).toBeTruthy();
        expect(done.review?.checkFailed).toBe(failures === 2);
        const history = await json<{ talks: TalkSummary[] }>(api("/api/talks", { headers }));
        expect(history.talks[0]?.checkFailed).toBe(failures === 2);
        const verified = failures === 1 ? 1 : 0;
        expect(done.review?.corrections).toHaveLength(verified);
        const { cards } = await json<{ cards: Card[] }>(api("/api/cards", { headers }));
        expect(cards).toHaveLength(verified);
      } finally {
        check.mockRestore();
        log.mockRestore();
      }
    },
  );

  it("shows what was wrong the last time and is right today, and only to them", async () => {
    const hold = async (headers: Headers, text: string) => {
      const talk = await startTalk(headers);
      await say(headers, talk.id, text);
      return json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    };
    const right = "Guten Tag, weil meine Heizung kaputt ist, rufe ich an.";
    const { headers } = await signedInUser();
    const first = await hold(headers, "Ich rufe an, weil meine Heizung ist kaputt.");
    expect(first.review?.corrections.map((c) => c.right)).toEqual([
      "weil meine Heizung kaputt ist",
    ]);
    expect(first.gotRight).toBeNull();
    const second = await hold(headers, right);
    expect(second.gotRight).toEqual({
      at: first.startedAt,
      wrong: "weil meine Heizung ist kaputt",
      now: right,
    });
    // Looked at later, the first one still knows nothing of the second
    expect((await json<Talk>(api(`/api/talks/${first.id}`, { headers }))).gotRight).toBeNull();
    expect((await hold((await signedInUser()).headers, right)).gotRight).toBeNull();
  });

  it("rolls back a failed finish and saves all results on retry", async () => {
    const { headers, user } = await signedInUser();
    const mistakes = () =>
      env.DB.prepare("SELECT mistakes FROM topic_progress WHERE user_id = ? AND topic = 'negation'")
        .bind(user.id)
        .first<number>("mistakes");
    const talk = await startTalk(headers, {
      kind: "exam",
      examId: "goethe-b1",
      partId: "praesentieren",
      promptId: "nachbarn",
    });
    await say(headers, talk.id, "Ich habe nicht Zeit.");
    const finish = () => api(`/api/talks/${talk.id}/finish`, post({}, headers));
    await env.DB.prepare(`CREATE TRIGGER fail_exam BEFORE INSERT ON exam_attempt
      BEGIN SELECT RAISE(ABORT, 'Failed to save exam'); END`).run();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect((await finish()).status).toBe(500);
    } finally {
      log.mockRestore();
      await env.DB.prepare("DROP TRIGGER fail_exam").run();
    }
    expect(await json(api(`/api/talks/${talk.id}`, { headers }))).toMatchObject({
      status: "active",
      review: null,
      exam: null,
    });
    expect(await json(api("/api/cards", { headers }))).toMatchObject({ cards: [] });
    expect(await mistakes()).toBeNull();
    const done = await json<Talk>(finish());
    expect(done.status).toBe("done");
    expect(await json<Talk>(finish())).toEqual(done);
    expect(await mistakes()).toBe(1);
    expect(done.review?.corrections).toHaveLength(1);
    expect(done.exam?.examId).toBe("goethe-b1");
    expect((await json<{ cards: Card[] }>(api("/api/cards", { headers }))).cards).toHaveLength(1);
    expect((await json<Today>(api("/api/today", { headers }))).week.at(-1)?.counts.exam).toBe(1);
  });

  it("finishes once, even when asked twice", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    await say(headers, talk.id, HEATING);
    const [first, second] = await Promise.all([
      json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers))),
      json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers))),
    ]);
    expect(first.status).toBe("done");
    expect(second).toEqual(first);
    const today = await json<Today>(api("/api/today", { headers }));
    expect(today.week.at(-1)?.counts.talk).toBe(1);
    const after = await api(`/api/talks/${talk.id}/turn`, post({ text: "Hallo?" }, headers));
    expect(after.status).toBe(409);
  });

  it("doesn't count a conversation until the learner has said something", async () => {
    const { headers } = await signedInUser();
    const used = async () =>
      (await json<Today>(api("/api/today", { headers }))).allowance.talk.used;
    // Looking at one after the other, and closing the tab
    const looked = await startTalk(headers);
    for (let i = 0; i < 5; i++) await startTalk(headers);
    expect(await used()).toBe(0);
    expect((await json<Talk>(api(`/api/talks/${looked.id}`, { headers }))).status).toBe("empty");
    // Hearing them out is still looking
    const talk = await startTalk(headers);
    await api(`/api/talks/${talk.id}/turn?start`, post({}, headers)).then((r) => r.text());
    expect(await used()).toBe(0);
    await say(headers, talk.id, "Guten Tag!");
    expect(await used()).toBe(1);
    await startTalk(headers);
    expect(await used()).toBe(1);
    expect((await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).status).toBe("active");
    // Only what's worth going back to is in the history
    const { talks } = await json<{ talks: TalkSummary[] }>(api("/api/talks", { headers }));
    expect(talks.map((t) => t.id)).toEqual([talk.id]);
  });

  it("changes the pace until somebody has spoken", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const pace = (value: string, who = headers) =>
      api(`/api/talks/${talk.id}`, { ...post({ pace: value }, who), method: "PATCH" });
    expect((await pace("real")).status).toBe(204);
    expect((await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).pace).toBe("real");
    expect((await pace("slow")).status).toBe(400);
    expect((await pace("patient", (await signedInUser()).headers)).status).toBe(404);
    await say(headers, talk.id, "Guten Tag!");
    expect((await pace("patient")).status).toBe(409);
    expect((await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).pace).toBe("real");
  });

  it("says what the task means before anybody has spoken", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const translate = (query: string) =>
      api(`/api/talks/${talk.id}/translate${query}`, post({}, headers));
    expect((await translate("")).status).toBe(404);
    expect((await json<Translation>(translate("?briefing"))).meaning).toBeTruthy();
  });

  it("doesn't charge for hanging up without a word", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    expect(done.status).toBe("empty");
    expect((await json<Today>(api("/api/today", { headers }))).allowance.talk.used).toBe(0);
    expect((await json<{ talks: unknown[] }>(api("/api/talks", { headers }))).talks).toEqual([]);
  });

  it("refunds an empty talk only once when two finishes race", async () => {
    const { headers } = await signedInUser();
    await say(headers, (await startTalk(headers)).id, "Guten Tag!");
    const talk = await startTalk(headers);
    const finish = () => json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    const [first, second] = await Promise.all([finish(), finish()]);
    expect(first.status).toBe("empty");
    expect(second).toEqual(first);
    expect((await json<Today>(api("/api/today", { headers }))).allowance.talk.used).toBe(1);
  });

  it("collects a long answer without interrupting", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers, {
      kind: "exam",
      examId: "goethe-b1",
      partId: "praesentieren",
      promptId: "nachbarn",
    });
    expect(talk.briefing.exam).toMatchObject({ kind: "monologue", minutes: 5 });
    await api(`/api/talks/${talk.id}/turn?start`, post({}, headers)).then((r) => r.text());
    const first = await events(
      await api(
        `/api/talks/${talk.id}/turn?more`,
        sound(headers, "Heute geht es um meine Nachbarn."),
      ),
    );
    expect(first.map((e) => e.type)).toEqual(["heard", "done"]);
    const last = await events(await api(`/api/talks/${talk.id}/turn`, sound(headers, "")));
    expect(last.some((event) => event.type === "delta")).toBe(true);
    const nothing = await events(await api(`/api/talks/${talk.id}/turn`, sound(headers, "")));
    expect(nothing.map((e) => e.type)).toEqual(["heard", "done"]);
    const { turns } = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(turns.map((t) => t.role)).toEqual(["partner", "learner", "partner"]);
  });

  it("doesn't save the same words twice when the reply is missing", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    await events(await api(`/api/talks/${talk.id}/turn?more=1`, post({ text: HEATING }, headers)));
    await say(headers, talk.id, HEATING);
    const saved = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(saved.turns.map((t) => t.role)).toEqual(["learner", "partner"]);
  });

  it("keeps repeated parts of a long answer, but not a part that is sent again", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const part = (query: string) =>
      api(`/api/talks/${talk.id}/turn?${query}`, post({ text: "Und dann, und dann." }, headers));
    const [one, two] = [crypto.randomUUID(), crypto.randomUUID()];
    for (const query of [`more=1&id=${one}`, `more=1&id=${two}`, `more=1&id=${two}&again=1`])
      await events(await part(query));
    const saved = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(saved.turns).toHaveLength(2);
  });

  it("neither writes an answer down twice nor replies twice when the way back breaks", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const id = crypto.randomUUID();
    const send = async (query: string, text = HEATING) =>
      events(await api(`/api/talks/${talk.id}/turn?${query}`, post({ text }, headers)));
    const first = await send(`id=${id}`);
    const reply = first.flatMap((e) => (e.type === "delta" ? [e.text] : [])).join("");
    const count = async () =>
      (await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).turns.map((t) => t.role);
    expect(await count()).toEqual(["learner", "partner"]);
    // The browser never saw any of it, so it sends the same thing again …
    expect(await send(`id=${id}&again=1`)).toEqual([
      { type: "heard", text: HEATING },
      { type: "done", ended: false },
    ]);
    // … also when the first one is still on its way
    expect(await send(`id=${id}`, "Etwas anderes.")).toMatchObject([{ type: "heard" }, {}]);
    // … and asks for the reply it missed
    expect(await send("start=1")).toEqual([
      { type: "delta", text: reply },
      { type: "done", ended: false },
    ]);
    expect(await count()).toEqual(["learner", "partner"]);
    // Somebody else's ID opens nothing
    const other = await startTalk((await signedInUser()).headers);
    expect(
      (await api(`/api/talks/${other.id}/turn?id=${id}&again=1`, post({ text: "x" }, headers)))
        .status,
    ).toBe(404);
  });

  it("keeps the reply the learner got to see when two are on their way", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    await events(await api(`/api/talks/${talk.id}/turn?more=1`, post({ text: HEATING }, headers)));
    const replies = async () =>
      (await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).turns.flatMap((t) =>
        t.role === "partner" ? [t.text] : [],
      );
    const save = (text: string, askedAgain: boolean, position = 1) =>
      saveReply(env.DB, talk.id, { position, text, askedAgain });
    await save("Die erste.", false);
    await save("Die zweite.", true);
    expect(await replies()).toEqual(["Die zweite."]);
    await save("Die erste, viel zu spät.", false);
    expect(await replies()).toEqual(["Die zweite."]);
    // The learner's own words are never written over
    await save("Hallo?", true, 0);
    expect((await json<Talk>(api(`/api/talks/${talk.id}`, { headers }))).turns[0]!.text).toBe(
      HEATING,
    );
  });

  it("still finds the last answer that fits into a conversation", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const id = crypto.randomUUID();
    await env.DB.batch(
      Array.from({ length: MAX_TURNS }, (_, i) =>
        env.DB.prepare(
          "INSERT INTO turn (id, talk_id, position, role, text, sent_id) VALUES (?, ?, ?, ?, ?, ?)",
        ).bind(
          crypto.randomUUID(),
          talk.id,
          i,
          i % 2 ? "learner" : "partner",
          `Satz ${i}.`,
          i === MAX_TURNS - 1 ? id : null,
        ),
      ),
    );
    const send = (query: string) =>
      api(`/api/talks/${talk.id}/turn?${query}`, post({ text: "Satz." }, headers));
    expect((await send(`id=${crypto.randomUUID()}`)).status).toBe(409);
    expect(await events(await send(`id=${id}&again=1`))).toMatchObject([{ type: "heard" }, {}]);
  });

  it("accepts only recorder WAV up to two minutes for both speech routes", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers);
    const valid = toWav(new Float32Array(16_000 * 120));
    headers.set("x-sentence", "Hallo");
    for (const path of [`/api/talks/${talk.id}/turn`, "/api/speech/check"]) {
      const upload = (body: Blob) => api(path, { method: "POST", headers, body });
      expect((await upload(valid)).status).toBe(200);
      expect((await upload(new Blob([valid, "xx"], { type: "audio/wav" }))).status).toBe(413);
      expect((await upload(new Blob(["x".repeat(200)], { type: "audio/ogg" }))).status).toBe(400);
      for (const offset of [0, 4, 8, 12, 16, 20, 22, 24, 28, 32, 34, 36, 40]) {
        const bytes = new Uint8Array(await toWav(new Float32Array(50)).arrayBuffer());
        bytes[offset] = bytes[offset]! ^ 1;
        expect((await upload(new Blob([bytes], { type: "audio/wav" }))).status).toBe(400);
      }
    }
  });

  it("checks input and keeps other people out", async () => {
    const ada = await signedInUser();
    const bob = await signedInUser();
    expect(
      (await api("/api/talks", post({ kind: "scene", sceneId: "nope", pace: "real" }, ada.headers)))
        .status,
    ).toBe(404);
    expect(
      (
        await api(
          "/api/talks",
          post(
            { kind: "rehearsal", situation: "kurz", mode: "in-person", pace: "real" },
            ada.headers,
          ),
        )
      ).status,
    ).toBe(400);
    const talk = await startTalk(ada.headers);
    expect((await api(`/api/talks/${talk.id}/turn`, post({ text: " " }, ada.headers))).status).toBe(
      400,
    );
    expect(
      (await api(`/api/talks/${talk.id}/turn`, sound(ada.headers, "x".repeat(6 * 1024 * 1024))))
        .status,
    ).toBe(413);
    for (const [path, init] of [
      [`/api/talks/${talk.id}`, { headers: bob.headers }],
      [`/api/talks/${talk.id}`, { method: "DELETE", headers: bob.headers }],
      [`/api/talks/${talk.id}/turn`, post({ text: "Hallo" }, bob.headers)],
      [`/api/talks/${talk.id}/help`, post({}, bob.headers)],
      [`/api/talks/${talk.id}/finish`, post({}, bob.headers)],
    ] as const) {
      expect((await api(path, init)).status, path).toBe(404);
    }
    const help = await json<{ ideas: unknown[] }>(
      api(`/api/talks/${talk.id}/help`, post({}, ada.headers)),
    );
    expect(help.ideas).toHaveLength(3);
    // Over is over: nothing more is asked of the model
    await env.DB.prepare("UPDATE talk SET status = 'empty' WHERE id = ?").bind(talk.id).run();
    for (const path of ["help", "translate", "translate?briefing"]) {
      expect((await api(`/api/talks/${talk.id}/${path}`, post({}, ada.headers))).status, path).toBe(
        409,
      );
    }
    expect(
      (await api(`/api/talks/${talk.id}`, { method: "DELETE", headers: ada.headers })).status,
    ).toBe(204);
  });

  it("enforces the plan, also for requests at the same moment", async () => {
    const { user, headers } = await signedInUser();
    const day = new Date().toISOString().slice(0, 10);
    const claims = await Promise.allSettled(
      Array.from({ length: PLANS.free.limits.talk.count + 2 }, () =>
        useAllowance(env.DB, { id: user.id, guest: false }, "talk", day),
      ),
    );
    expect(claims.filter((claim) => claim.status === "fulfilled")).toHaveLength(
      PLANS.free.limits.talk.count,
    );
    const statuses = await Promise.all(
      Array.from({ length: 2 }, async () => (await api("/api/talks", post(SCENE, headers))).status),
    );
    expect(statuses).toEqual([403, 403]);
    const refused = await json<{ error: { code: string } }>(
      api("/api/talks", post(SCENE, headers)),
    );
    expect(refused.error.code).toBe("plan_limit");
    await setPlan(user.id, "plus");
    expect((await api("/api/talks", post(SCENE, headers))).status).toBe(201);
  });

  it("turns a description into a rehearsal", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers, {
      kind: "rehearsal",
      situation: "I need to call my insurance about water damage in the kitchen",
      mode: "outgoing-call",
      pace: "patient",
    });
    expect(talk).toMatchObject({ kind: "rehearsal", sceneId: null });
    expect(talk.briefing).toMatchObject({ mode: "outgoing-call", register: "Sie" });
  });
});

describe("cards", () => {
  it("finds the first scheduled return across all of this learner's cards", async () => {
    const { headers, user } = await signedInUser();
    await api(
      "/api/cards",
      post({ cards: [{ front: "die Tür" }, { front: "das Haus" }] }, headers),
    );
    await env.DB.prepare(
      "UPDATE card SET due_at = CASE front WHEN 'die Tür' THEN '2099-01-01T10:00:00.000Z' ELSE '2099-01-03T08:00:00.000Z' END WHERE user_id = ?",
    )
      .bind(user.id)
      .run();
    const expected = { due: 0, nextDueAt: "2099-01-01T10:00:00.000Z" };
    expect(await json(api("/api/cards/due", { headers }))).toMatchObject(expected);
    expect((await json<Today>(api("/api/today", { headers }))).cards).toMatchObject(expected);
    const other = await signedInUser();
    expect(await json(api("/api/cards/due", { headers: other.headers }))).toMatchObject({
      nextDueAt: null,
    });
  });

  it("adds once, reviews, reschedules, edits and deletes", async () => {
    const { headers } = await signedInUser();
    const cards = [
      { front: "der Termin", back: "appointment" },
      { front: "Der Termin.", back: "again" },
      { front: "die Frist", back: "deadline" },
    ];
    const added = await json<{ added: number; skipped: number }>(
      api("/api/cards", post({ cards }, headers)),
    );
    expect(added).toEqual({ added: 2, skipped: 1 });
    expect(await json(api("/api/cards", post({ cards }, headers)))).toEqual({
      added: 0,
      skipped: 3,
    });

    const due = await json<DueCards>(api("/api/cards/due", { headers }));
    expect(due.due).toBe(2);
    const [card, other] = due.cards;
    const next = due.next[card!.id]!;
    expect(next.again).toBeLessThan(next.good);
    expect(next.good).toBeLessThan(next.easy);

    const { card: reviewed } = await json<{ card: Card }>(
      api(`/api/cards/${card!.id}/review`, post({ grade: "good" }, headers)),
    );
    expect(reviewed.reps).toBe(1);
    // On the day the button said, but in the morning
    const early = next.good - (Date.parse(reviewed.dueAt) - Date.now()) / 60_000;
    expect(early).toBeGreaterThan(-1);
    expect(early).toBeLessThan(1440);
    expect((await json<DueCards>(api("/api/cards/due", { headers }))).due).toBe(1);

    const patch = { ...post({ back: "time limit" }, headers), method: "PATCH" };
    expect((await json<{ card: Card }>(api(`/api/cards/${other!.id}`, patch))).card.back).toBe(
      "time limit",
    );
    const clash = { ...post({ front: card!.front }, headers), method: "PATCH" };
    expect((await api(`/api/cards/${other!.id}`, clash)).status).toBe(409);

    const bob = await signedInUser();
    // What it means is asked once. What they wrote themselves stays
    const means = async (id: string, who = headers) => {
      const answer = await api(`/api/cards/${id}/meaning`, post(undefined, who));
      return answer.ok ? (await answer.json<{ meaning: string }>()).meaning : answer.status;
    };
    expect(await means(other!.id)).toBe("time limit");
    expect(await means(card!.id, bob.headers)).toBe(404);
    expect((await api(`/api/cards/${card!.id}/meaning`, { method: "POST" })).status).toBe(401);
    expect(
      (await api(`/api/cards/${card!.id}/review`, post({ grade: "good" }, bob.headers))).status,
    ).toBe(404);
    expect(
      (await api(`/api/cards/${card!.id}`, { method: "DELETE", headers: bob.headers })).status,
    ).toBe(404);
    expect((await api(`/api/cards/${card!.id}`, { method: "DELETE", headers })).status).toBe(204);
    expect(
      (await api(`/api/cards/${other!.id}/review`, post({ grade: "perfect" }, headers))).status,
    ).toBe(400);
  });

  it("takes a big import", async () => {
    const { headers } = await signedInUser();
    const cards = Array.from({ length: 300 }, (_, i) => ({ front: `Wort ${i}`, back: `${i}` }));
    expect(await json(api("/api/cards", post({ cards, source: "import" }, headers)))).toEqual({
      added: 300,
      skipped: 0,
    });
    expect((await json<{ cards: Card[] }>(api("/api/cards", { headers }))).cards).toHaveLength(300);
  });
});

describe("exams", () => {
  const WRITING = { examId: "goethe-b1", partId: "email-privat", promptId: "neuer-job" };

  it("only tells the grader about corrections that passed the second opinion", async () => {
    const { headers } = await signedInUser();
    const text = "Ich habe nicht Zeit. Ich warte seit drei Tage.";
    const check = vi.spyOn(checkModelSchema, "parse").mockReturnValueOnce({
      corrections: [
        { id: 0, reason: "Dative", verdict: "mistake" },
        { id: 1, reason: "No change", verdict: "fine" },
      ],
      tips: [],
    });
    const calls = vi.spyOn(scripted, "fakeStructured");
    try {
      const attempt = await json<ExamAttempt>(
        api("/api/exams/writing", post({ ...WRITING, text }, headers)),
      );
      expect(attempt.feedback.corrections?.map((c) => c.topic)).toEqual(["dativ"]);
      const prompt = calls.mock.calls
        .find(([purpose]) => purpose === "writing grade")?.[1]
        .at(-1)?.content;
      expect(prompt).toContain("seit drei Tagen");
      expect(prompt).not.toContain("Ich habe keine Zeit");
    } finally {
      calls.mockRestore();
      check.mockRestore();
    }
  });

  it("lets a guest drill and use one exam task across writing and speaking", async () => {
    const headers = await guestSession("198.51.100.47");
    for (const topic of ["gender", "passive"]) {
      expect(
        (await api("/api/training", post({ topic, answers: [true, false] }, headers))).status,
      ).toBe(204);
    }
    const answer = { ...WRITING, text: "Lieber Samir, ich habe eine neue Stelle. Bis bald." };
    expect((await api("/api/exams/writing", post(answer, headers))).ok).toBe(true);
    const task = { kind: "exam", examId: "goethe-b1", partId: "planen", promptId: "abschied" };
    expect((await api("/api/talks", post(task, headers))).status).toBe(403);
    const other = await guestSession("198.51.100.48");
    expect((await api("/api/talks", post(task, other))).status).toBe(201);
  });

  it("scores writing, caps what's too short, and shows readiness", async () => {
    const { user, headers } = await signedInUser();
    await setPlan(user.id, "plus");
    const long = Array.from({ length: 90 }, () => "Wohnung").join(" ");
    const good = await json<ExamAttempt>(
      api("/api/exams/writing", post({ ...WRITING, text: long }, headers)),
    );
    expect(good.feedback).toMatchObject({ bands: { task: "A" }, percent: 75, low: 67, high: 83 });
    const short = await json<ExamAttempt>(
      api(
        "/api/exams/writing",
        post({ ...WRITING, text: "Lieber Samir, ich habe nicht Zeit. Bis bald!" }, headers),
      ),
    );
    // Eight words of eighty: the model's A for the task doesn't count
    expect(short.feedback.bands.task).toBe("E");
    expect(short.feedback.percent).toBe(0);
    expect(short.feedback.corrections?.map((c) => c.topic)).toEqual(["negation"]);

    const exams = await json<ExamsResponse>(api("/api/exams", { headers }));
    expect(exams.attempts).toHaveLength(2);
    expect(exams.readiness["goethe-b1"]?.[1]).toMatchObject({
      skill: "writing",
      verdict: "unknown",
      tried: 1,
      parts: 3,
    });

    const bob = await signedInUser();
    expect((await api(`/api/exams/attempts/${good.id}`, { headers: bob.headers })).status).toBe(
      404,
    );
    expect((await json<ExamAttempt>(api(`/api/exams/attempts/${good.id}`, { headers }))).text).toBe(
      long,
    );
  });

  it("scores a speaking part when it ends", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers, {
      kind: "exam",
      examId: "goethe-b1",
      partId: "planen",
      promptId: "abschied",
    });
    await say(
      headers,
      talk.id,
      Array.from({ length: 12 }, () => "Wir könnten am Samstag ein Fest machen.").join(" "),
    );
    const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
    expect(done.exam).toMatchObject({ partId: "planen", percent: 63 });
    const exams = await json<ExamsResponse>(api("/api/exams", { headers }));
    expect(exams.attempts[0]?.talkId).toBe(talk.id);
  });

  it("starts the A2 question exchange with four cues", async () => {
    const { headers } = await signedInUser();
    const talk = await startTalk(headers, {
      kind: "exam",
      examId: "goethe-a2",
      partId: "fragen",
      promptId: "person",
    });
    expect(talk.briefing).toMatchObject({
      register: "du",
      exam: { minutes: 3, kind: "dialogue" },
    });
    expect(talk.briefing.exam?.points).toHaveLength(4);
  });

  it("allows a slower monologue at A2 and still caps short B1 talks", async () => {
    const { headers } = await signedInUser();
    for (const [examId, partId, promptId, band] of [
      ["goethe-a2", "erzaehlen", "morgen", "B"],
      ["goethe-b1", "praesentieren", "reparieren", "D"],
    ]) {
      const talk = await startTalk(headers, { kind: "exam", examId, partId, promptId });
      // 50 words cover more than 60% of 3 × 25, but less than 35% of 5 × 45.
      await say(
        headers,
        talk.id,
        "Ich fahre jeden Morgen mit dem Fahrrad in die Stadt. ".repeat(5),
      );
      const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
      expect(done.exam?.bands.task).toBe(band);
    }
  });

  it("starts and scores all four DTZ parts without a pass verdict", async () => {
    const { headers, user } = await signedInUser();
    await setPlan(user.id, "plus");
    for (const [partId, promptId, minutes] of [
      ["vorstellen", "ueber-mich", 2],
      ["bild", "paket", 3],
      ["planen", "lerngruppe", 6],
    ]) {
      const task = { examId: "dtz", partId, promptId };
      const talk = await startTalk(headers, { kind: "exam", ...task });
      expect(talk.briefing.exam).toMatchObject({ ...task, minutes });
      await say(
        headers,
        talk.id,
        "Ich lerne mit meinen Nachbarn jeden Mittwoch zusammen Deutsch. ".repeat(11),
      );
      const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, headers)));
      expect(done.exam).toMatchObject({ ...task, low: 55, high: 71 });
    }
    const letter = {
      examId: "dtz",
      partId: "brief",
      promptId: "kurswechsel",
      text: "Ich möchte ab Montag einen Kurs am Abend besuchen. ".repeat(9),
    };
    const attempt = await json<ExamAttempt>(api("/api/exams/writing", post(letter, headers)));
    expect(attempt.feedback).toMatchObject({ low: 67, high: 83 });
    const exams = await json<ExamsResponse>(api("/api/exams", { headers }));
    expect(exams.readiness.dtz).toMatchObject([
      { skill: "speaking", verdict: "estimate", tried: 3, score: { low: 55, high: 71 } },
      { skill: "writing", verdict: "estimate", tried: 1, score: { low: 67, high: 83 } },
    ]);
  });

  it("rejects unknown tasks and keeps the real result", async () => {
    const { headers } = await signedInUser();
    const text = "Ein Text, der lang genug ist.";
    expect(
      (await api("/api/exams/writing", post({ ...WRITING, promptId: "x", text }, headers))).status,
    ).toBe(404);
    expect(
      (
        await api(
          "/api/exams/writing",
          post({ ...WRITING, partId: "planen", promptId: "abschied", text }, headers),
        )
      ).status,
    ).toBe(404);
    expect(
      (await api("/api/exams/outcome", post({ examId: "goethe-b1", passed: true }, headers)))
        .status,
    ).toBe(204);
    expect((await json<ExamsResponse>(api("/api/exams", { headers }))).outcomes).toEqual({
      "goethe-b1": { passed: true },
    });
  });
});

describe("letters", () => {
  const TEXT =
    "Sehr geehrte Damen und Herren, bitte überweisen Sie den offenen Betrag bis zum 15.01.2027. Kundennummer 4711-0815.";

  it("explains, and drops numbers that aren't in the letter", async () => {
    const { headers } = await signedInUser();
    const letter = await json<Letter>(api("/api/letters", post({ text: TEXT }, headers)));
    expect(letter).toMatchObject({ deadline: "2027-01-15", done: false });
    expect(letter.analysis.deadlineSource).toBe("printed");
    expect(letter.analysis.actions.map((a) => a.by)).toEqual(["2027-01-08", "2027-01-15"]);
    expect(letter.analysis.passages).toHaveLength(1);
    // The script also claims "84,20 €", which this letter doesn't say
    expect(letter.analysis.facts).toEqual([{ label: "Customer number", value: "4711-0815" }]);

    const reply = await json<{ body: string }>(
      api(`/api/letters/${letter.id}/reply`, post({ intent: "I paid today" }, headers)),
    );
    expect(reply.body).toContain("Mit freundlichen Grüßen");
    const done = { ...post({ done: true }, headers), method: "PATCH" };
    expect((await json<Letter>(api(`/api/letters/${letter.id}`, done))).done).toBe(true);

    const bob = await signedInUser();
    expect((await api(`/api/letters/${letter.id}`, { headers: bob.headers })).status).toBe(404);
    expect(
      (await api(`/api/letters/${letter.id}/reply`, post({ intent: "Read it to me" }, bob.headers)))
        .status,
    ).toBe(404);
    expect((await api(`/api/letters/${letter.id}`, { method: "DELETE", headers })).status).toBe(
      204,
    );
  });

  it("reads photos, refuses other files, and limits free accounts", async () => {
    const { headers } = await signedInUser();
    const photo = (type: string) => {
      const merged = new Headers(headers);
      merged.set("content-type", type);
      return { method: "POST", headers: merged, body: new Uint8Array(500) };
    };
    expect((await api("/api/letters", photo("image/heic"))).status).toBe(415);
    expect((await api("/api/letters", photo("image/jpeg"))).status).toBe(201);
    expect((await api("/api/letters", post({ text: TEXT }, headers))).status).toBe(201);
    // The refused file didn't count
    expect((await api("/api/letters", post({ text: TEXT }, headers))).status).toBe(403);
  });
});

describe("practice", () => {
  it("looks up words, checks speech and records drills", async () => {
    const { headers } = await signedInUser();
    expect(await json(api("/api/words/lookup", post({ word: "Heizung" }, headers)))).toMatchObject({
      de: "die Heizung",
    });
    const target = new Headers(headers);
    target.set("x-sentence", encodeURIComponent("weil meine Heizung kaputt ist"));
    const right = await json<SpeechCheck>(
      api("/api/speech/check", sound(target, "Weil meine Heizung kaputt ist.")),
    );
    expect(right.correct).toBe(true);
    const wrong = await json<SpeechCheck>(
      api("/api/speech/check", sound(target, "weil meine Heizung ist kaputt")),
    );
    expect(wrong.correct).toBe(false);
    expect((await api("/api/speech/check", sound(headers, "x"))).status).toBe(400);

    expect(
      (await api("/api/training", post({ topic: "dativ", answers: [true, true, false] }, headers)))
        .status,
    ).toBe(204);
    expect(
      (await api("/api/training", post({ topic: "x", answers: [true] }, headers))).status,
    ).toBe(400);
    const progress = await json<Progress>(api("/api/progress", { headers }));
    expect(progress.topics[0]).toMatchObject({ topic: "dativ", correct: 2, wrong: 1 });
    expect(progress.days).toHaveLength(84);
  });

  it("picks the drill that matters most", () => {
    const topic = (
      name: string,
      mistakes: number,
      strength: number,
      practicedAt: string | null = null,
    ) => ({ topic: name, correct: 0, wrong: 0, mistakes, strength, practicedAt });
    expect(chooseDrill([], "B1", "2026-12-23")).toMatchObject({
      topic: "adjectives",
      reason: "new",
    });
    expect(
      chooseDrill([topic("dativ", 4, 0.1), topic("verb-last", 1, 0)], "A2", "2026-12-23"),
    ).toMatchObject({ topic: "dativ", reason: "mistakes" });
    // Done today already: something else
    expect(
      chooseDrill(
        [
          topic("dativ", 4, 0.1, "2026-12-23T08:00:00Z"),
          topic("plural", 0, 0.4, "2026-12-01T08:00:00Z"),
        ],
        "A2",
        "2026-12-23",
      ),
    ).toMatchObject({ topic: "plural", reason: "weak" });
    // Their learning plan comes after mistakes, and before everything else
    const planned = (...topics: ReturnType<typeof topic>[]) =>
      chooseDrill(topics, "A2", "2026-12-23", "UTC", "verb-last");
    expect(planned(topic("dativ", 4, 0.1))).toMatchObject({ topic: "dativ" });
    expect(planned(topic("plural", 0, 0.4, "2026-12-01T08:00:00Z"))).toMatchObject({
      topic: "verb-last",
      reason: "plan",
    });
    for (const done of [
      topic("verb-last", 0, 0.8),
      topic("verb-last", 0, 0.2, "2026-12-23T08:00:00Z"),
    ]) {
      expect(planned(done).reason).not.toBe("plan");
    }
    expect(
      strengthAfter(
        0,
        Array.from({ length: 10 }, () => true),
      ),
    ).toBeGreaterThan(0.85);
  });

  it("counts weeks from Monday", () => {
    expect(weekOf("2026-12-23")).toBe("2026-12-21");
    expect(weekOf("2026-12-27")).toBe("2026-12-21");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

describe("the learner", () => {
  it("keeps a profile and exports everything", async () => {
    const { headers } = await signedInUser();
    const patch = (body: unknown) =>
      api("/api/profile", { ...post(body, headers), method: "PATCH" });
    expect((await patch({ timezone: "Mars/Base" })).status).toBe(400);
    expect((await patch({ language: "xx" })).status).toBe(400);
    const profile = await json<Profile>(
      patch({
        level: "B1",
        language: "hi",
        examId: "goethe-b1",
        examDate: "2027-03-14",
        onboarded: true,
      }),
    );
    expect(profile).toMatchObject({
      level: "B1",
      language: "hi",
      pace: "patient",
      onboarded: true,
    });
    expect((await json<Profile>(patch({ pace: "real" }))).onboarded).toBe(true);
    await api("/api/cards", post({ cards: [{ front: "der Zug" }] }, headers));
    const file = await json<{ cards: unknown[]; profile: Profile }>(
      api("/api/export", { headers }),
    );
    expect(file.cards).toHaveLength(1);
    expect(file.profile.examDate).toBe("2027-03-14");
  });

  it("keeps what people tell us, once per conversation and only about their own", async () => {
    const guest = await guestSession("198.51.100.49");
    const talk = await startTalk(guest);
    const tell = async (body: object, who = guest) =>
      (await api("/api/feedback", post(body, who))).status;
    expect(await tell({ talkId: talk.id, helped: false })).toBe(204);
    expect(await tell({ talkId: talk.id, helped: false, text: " Too strict. " })).toBe(204);
    expect(await tell({ text: "I'd like more scenes at work." })).toBe(204);
    expect(await tell({ text: "  " })).toBe(400);
    expect(await tell({ helped: true })).toBe(400);
    expect(await tell({ text: "x".repeat(2001) })).toBe(400);
    const { headers } = await signedInUser();
    expect(await tell({ talkId: talk.id, helped: true, text: "Not mine" }, headers)).toBe(404);
    // Looked up again and tapped once more: what they wrote stays
    expect(await tell({ talkId: talk.id, helped: false })).toBe(204);
    const file = await json<{ feedback: object[] }>(api("/api/export", { headers: guest }));
    expect(file.feedback).toMatchObject([
      { talk_id: talk.id, helped: 0, text: "Too strict." },
      { talk_id: null, helped: null, text: "I'd like more scenes at work." },
    ]);
  });

  it("keeps a suggested level separate from a guest's choice", async () => {
    const headers = await guestSession("198.51.100.46");
    const save = (body: object) =>
      json<Profile>(api("/api/profile", { ...post(body, headers), method: "PATCH" }));
    expect((await save({ onboarded: true })).levelKnown).toBe(false);
    await startTalk(headers);
    expect(await save({ language: "tr" })).toMatchObject({ levelKnown: false, language: "tr" });
    await save({ level: "A1" });
    expect(await save({ language: "fr" })).toMatchObject({
      levelKnown: true,
      level: "A1",
      language: "fr",
    });
  });

  it("lets a guest talk once and hands everything over at sign-up", async () => {
    const cookieOf = (r: Response) =>
      r.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
    const guest = await guestSession("198.51.100.9");
    const talk = await startTalk(guest);
    await api(`/api/talks/${talk.id}/live`, post({}, guest));
    await say(guest, talk.id, HEATING);
    const done = await json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, guest)));
    expect(done.review?.corrections.length).toBeGreaterThan(0);
    const second = await json<{ error: { code: string; message: string } }>(
      api("/api/talks", post(SCENE, guest)),
    );
    expect(second.error.code).toBe("guest_limit");
    expect(second.error.message).toContain("You've used your guest");
    const today = await json<Today>(api("/api/today", { headers: guest }));
    expect(today).toMatchObject({
      guest: true,
      name: "",
      allowance: { talk: { used: 1, limit: 1, per: "guest" } },
    });

    const { user, headers: account } = await signedInUser();
    await api("/api/cards", post({ cards: [{ front: "der Zug" }] }, account));
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    await api(
      "/api/auth/email-otp/send-verification-otp",
      post({ email: user.email, type: "sign-in" }, guest),
    );
    await vi.waitFor(() => expect(log.mock.calls.flat().join("\n")).toContain(`To ${user.email}`));
    const otp = /sign-in code is (\d{6})/.exec(log.mock.calls.flat().join("\n"))?.[1];
    log.mockRestore();
    const signedIn = await api(
      "/api/auth/sign-in/email-otp",
      post({ email: user.email, otp }, guest),
    );
    expect(signedIn.status).toBe(200);
    const headers = new Headers({ cookie: cookieOf(signedIn) });
    const saved = await json<Talk>(api(`/api/talks/${talk.id}`, { headers }));
    expect(saved.turns).toEqual(done.turns);
    expect(saved.review).toEqual(done.review);
    expect((await json<{ cards: Card[] }>(api("/api/cards", { headers }))).cards).toHaveLength(2);
    await vi.waitFor(async () => {
      expect(
        await env.DB.prepare("SELECT seconds FROM live_call WHERE user_id = ? AND guest = 1")
          .bind(user.id)
          .first("seconds"),
      ).toBe(42);
    });
    expect((await json<Today>(api("/api/today", { headers }))).live).toMatchObject({
      used: 1,
      per: "month",
    });
  });

  it("forgets guests who never came back", async () => {
    const { forgetOldGuests } = await import("@/worker/lib/guests.ts");
    const guest = async (id: string, age: string) => {
      const day = new Date(Date.now() - Number(age) * 86_400_000).toISOString();
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt, isAnonymous) VALUES (?1, '', ?1 || '@guest.invalid', 0, ?2, ?2, 1)`,
        ).bind(id, day),
        env.DB.prepare("INSERT INTO usage VALUES (?, 'talk', 'guest', 1)").bind(id),
      ]);
    };
    await guest("guest-old", "31");
    await guest("guest-week", "7");
    await guest("guest-today", "0");

    await forgetOldGuests(env.DB);
    const { results } = await env.DB.prepare(
      `SELECT id FROM "user" WHERE id LIKE 'guest-%' ORDER BY id`,
    ).all<{ id: string }>();
    expect(results.map((r) => r.id)).toEqual(["guest-today", "guest-week"]);
    await env.DB.prepare(`DELETE FROM "user" WHERE id LIKE 'guest-%'`).run();
  });

  it("stops one account from using up everybody's model calls", async () => {
    const { CALLS_A_DAY, countCall } = await import("@/worker/lib/ai.ts");
    const { user } = await signedInUser();
    await countCall(env.DB, user.id);
    await env.DB.prepare("UPDATE usage SET count = ? WHERE user_id = ? AND kind = 'call'")
      .bind(CALLS_A_DAY.account - 1, user.id)
      .run();
    await countCall(env.DB, user.id);
    await expect(countCall(env.DB, user.id)).rejects.toMatchObject({ status: 429 });
  });

  it("stops when everybody's model calls for the day are used up", async () => {
    const { CALLS_A_DAY, countCall } = await import("@/worker/lib/ai.ts");
    const { user } = await signedInUser();
    await countCall(env.DB, user.id);
    const set = (count: number) =>
      env.DB.prepare("UPDATE day_total SET count = ? WHERE kind = 'call'").bind(count).run();
    await set(CALLS_A_DAY.everybody - 1);
    await countCall(env.DB, user.id);
    await expect(countCall(env.DB, user.id)).rejects.toMatchObject({ code: "full_today" });
    await set(0);
  });

  it("doesn't start the day over for an account that's deleted and made again", async () => {
    const { keepCalls, returnCalls } = await import("@/worker/lib/plans.ts");
    const { countCall } = await import("@/worker/lib/ai.ts");
    const { user } = await signedInUser();
    await countCall(env.DB, user.id);
    await countCall(env.DB, user.id);
    await keepCalls(env.DB, user);
    const { user: again } = await signedInUser();
    await returnCalls(env.DB, { id: again.id, email: user.email.toUpperCase() });
    const count = await env.DB.prepare(
      "SELECT count FROM usage WHERE user_id = ? AND kind = 'call'",
    )
      .bind(again.id)
      .first("count");
    expect(count).toBe(2);
  });

  it("limits minutes of speech, by address for guests and for everybody", async () => {
    const { SOUND_A_DAY, countSound } = await import("@/worker/lib/plans.ts");
    const idOf = async (headers: Headers) =>
      (await json<{ user: { id: string } }>(api("/api/me", { headers }))).user.id;
    await env.DB.prepare("DELETE FROM day_total").run();
    const first = await idOf(await guestSession("198.51.100.120"));
    await countSound(env.DB, first, SOUND_A_DAY.address * 60);
    const second = await idOf(await guestSession("198.51.100.120"));
    await expect(countSound(env.DB, second, 10)).rejects.toMatchObject({ code: "sound_limit" });
    const { user } = await signedInUser();
    await countSound(env.DB, user.id, 10);
    await env.DB.prepare("UPDATE day_total SET count = ? WHERE kind = 'sound'")
      .bind(SOUND_A_DAY.everybody * 60)
      .run();
    await expect(countSound(env.DB, user.id, 10)).rejects.toMatchObject({ code: "full_today" });
    await env.DB.prepare("DELETE FROM day_total").run();
  });

  it("doesn't send silence to the speech recognition", async () => {
    const { isSilent } = await import("@/worker/lib/ai.ts");
    const quiet = toWav(new Float32Array(16_000));
    const spoken = toWav(Float32Array.from({ length: 16_000 }, (_, i) => Math.sin(i / 20) / 50));
    expect(isSilent(await quiet.arrayBuffer())).toBe(true);
    expect(isSilent(await spoken.arrayBuffer())).toBe(false);
  });

  it("keeps an account that still pays when Polar can't be told", async () => {
    // Selling is switched off here, but somebody bought Plus before that
    const { user, headers } = await signedInUser();
    await setPlan(user.id, "plus");
    await env.DB.prepare("UPDATE billing SET subscription_id = 'sub_1' WHERE user_id = ?")
      .bind(user.id)
      .run();
    let status = 401;
    const asked: string[] = [];
    const fetching = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      asked.push(url instanceof Request ? url.url : String(url));
      expect(url instanceof Request ? url.method : init?.method).toBe("DELETE");
      return new Response(null, { status });
    });
    const left = () =>
      env.DB.prepare(`SELECT COUNT(*) AS n FROM "user" WHERE id = ?`).bind(user.id).first("n");
    const leave = () => api("/api/auth/delete-user", post({}, headers));
    expect((await leave()).status).toBeGreaterThanOrEqual(400);
    expect(await left()).toBe(1);
    status = 204;
    expect((await leave()).status).toBe(200);
    expect(await left()).toBe(0);
    expect(asked).toHaveLength(2);
    expect(asked[0]).toContain(`/customers/external/${user.id}`);
    fetching.mockRestore();
  });

  it("deletes the account and everything in it", async () => {
    const { user, headers } = await signedInUser();
    const talk = await startTalk(headers);
    await say(headers, talk.id, HEATING);
    await api(`/api/talks/${talk.id}/finish`, post({}, headers));
    const gone = await api("/api/auth/delete-user", post({}, headers));
    expect(gone.status).toBe(200);
    for (const table of ["talk", "card", "topic_progress", "activity", "usage"]) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`)
        .bind(user.id)
        .first<{ n: number }>();
      expect(row?.n, table).toBe(0);
    }
    expect(
      (
        await env.DB.prepare("SELECT COUNT(*) AS n FROM turn WHERE talk_id = ?")
          .bind(talk.id)
          .first<{ n: number }>()
      )?.n,
    ).toBe(0);
    expect(BASE).toBeTruthy();
  });
});

describe("the people", () => {
  it("takes a feminine job title for a woman", () => {
    expect(genderFor("Erzieherin in der Kita", "any")).toBe("female");
    expect(genderFor("Neue Nachbarin", "any")).toBe("female");
    expect(genderFor("Erzieher in der Kita", "any")).toBe("any");
    expect(genderFor("Cousin", "any")).toBe("any");
    expect(genderFor("Admin in der IT", "any")).toBe("any");
    expect(genderFor("Vermieter", "male")).toBe("male");
  });
  it("gives women the feminine role", () => {
    expect(feminineRole("Mitarbeiter im IT-Support")).toBe("Mitarbeiterin im IT-Support");
    expect(feminineRole("Bankangestellter am Serviceschalter")).toBe(
      "Bankangestellte am Serviceschalter",
    );
    expect(feminineRole("Vorgesetzter im Büro")).toBe("Vorgesetzte im Büro");
    expect(feminineRole("Vorsitzender im Verein")).toBe("Vorsitzende im Verein");
    expect(feminineRole("Übersetzer")).toBe("Übersetzerin");
    expect(feminineRole("Hausarzt")).toBe("Hausärztin");
    expect(feminineRole("Kollege aus deinem Team")).toBe("Kollegin aus deinem Team");
    expect(feminineRole("Führungskraft und Abteilungsleiter")).toBe(
      "Führungskraft und Abteilungsleiterin",
    );
    expect(feminineRole("Tandempartner, der Englisch lernen will")).toBe(
      "Tandempartnerin, die Englisch lernen will",
    );
    expect(feminineRole("Pendler, der dir gegenübersitzt")).toBe(
      "Pendlerin, die dir gegenübersitzt",
    );
    expect(feminineRole("Gast auf der Party, alter Freund des Gastgebers")).toBe(
      "Gast auf der Party, alte Freundin des Gastgebers",
    );
    expect(feminineRole("Anwohner, der mit seinem Hund spazieren geht")).toBe(
      "Anwohnerin, die mit ihrem Hund spazieren geht",
    );
  });
});
