import { env } from "cloudflare:workers";
import { beforeAll, describe, expect, it } from "vitest";

import type { Person, Talk, Today } from "@/shared/api.ts";
import { DOORSTEP, EXAM_DOOR, EXAM_OF_LEVEL } from "@/shared/content/doorstep.ts";
import { EXAM_BY_ID, findPart } from "@/shared/content/exams.ts";
import { feminineRole } from "@/worker/lib/people.ts";
import { SEQUELS } from "@/worker/content/sequels.ts";
import { SCENE_BY_ID, type Scene } from "@/worker/lib/scenes.ts";
import { saidBefore, sequelScene } from "@/worker/lib/sequels.ts";
import { talkPrompt } from "@/worker/lib/talk-prompt.ts";

import { api, guestSession, post, setPlan, signedInUser } from "./helpers.ts";

const BAKERY = "baeckerei-morgens";
const person = (gender: Person["gender"], name = "Kim Weber"): Person => ({
  name,
  role: "",
  gender,
  age: 40,
  mood: "",
  seed: 1,
});

describe("stories that go on", () => {
  it("fit the scene they follow, for a man and for a woman", () => {
    for (const id of Object.keys(SEQUELS)) {
      const [root, ...branches] = id.split("/");
      const scene = SCENE_BY_ID.get(root!);
      expect(scene, id).toBeDefined();
      // A third part has to follow a second one
      if (branches.length) expect(SEQUELS[root!], id).toBeDefined();
      for (const gender of ["male", "female"] as const) {
        for (const outcome of ["reached", "partly"]) {
          const next = sequelScene({
            id: "first",
            scene_id: id,
            status: "done",
            scene: JSON.stringify(scene),
            person: JSON.stringify(person(gender, scene!.register === "Sie" ? "Kim Weber" : "Kim")),
            review: JSON.stringify({ outcome }),
          })!;
          const { title, summary, place, goal, complication, learnerSituation, mission } = next;
          const texts = [title, summary, place, goal, complication, learnerSituation, mission!];
          for (const text of texts) {
            expect(text).not.toMatch(/[{}|]/);
            expect(text).not.toBe("");
            expect(text).not.toMatch(/\b(bei|mit|von|für|rufst|nur) Herr /);
          }
          expect(learnerSituation).toMatch(/\b(du|dich|dir|dein)/i);
          expect(next.level).toBe(scene!.level);
          expect(next.keyVocab).toHaveLength(5);
          expect(Object.keys(next.glosses!)).toEqual(next.keyVocab);
        }
      }
    }
  });
});

describe("the front page", () => {
  it("shows guests the person they'll meet, who fits the scene", async () => {
    const guest = await guestSession("198.51.100.77");
    const doorstep = DOORSTEP[1]!;
    const talk = (await (
      await api(
        "/api/talks",
        post({ kind: "scene", sceneId: doorstep.sceneId, pace: "patient" }, guest),
      )
    ).json()) as Talk;
    expect(talk.person).toEqual(doorstep.person);
    for (const { sceneId, level, person: shown } of DOORSTEP) {
      const scene = SCENE_BY_ID.get(sceneId)!;
      expect(scene.level).toBe(level);
      expect(["any", shown.gender]).toContain(scene.character.gender);
      expect(shown.role).toBe(
        shown.gender === "female" ? feminineRole(scene.character.role) : scene.character.role,
      );
    }
  });

  it("starts an exam task for guests, one of each, with somebody to talk to", async () => {
    for (const [examId, task] of Object.entries(EXAM_DOOR)) {
      const part = findPart(task.examId, task.partId)?.part;
      expect(task.examId).toBe(examId);
      expect(part).toMatchObject({ skill: "speaking", kind: "dialogue" });
      expect(part?.prompts.map((p) => p.id)).toContain(task.promptId);
    }
    for (const [level, examId] of Object.entries(EXAM_OF_LEVEL)) {
      expect(EXAM_BY_ID.get(examId)?.level).toBe(level);
    }
    const guest = await guestSession("198.51.100.78");
    const start = () => api("/api/talks", post({ kind: "exam", ...EXAM_DOOR.dtz }, guest));
    const talk = (await (await start()).json()) as Talk;
    expect(talk).toMatchObject({ kind: "exam", briefing: { exam: { kind: "dialogue" } } });
    // Looking is free, saying something isn't
    await (await api(`/api/talks/${talk.id}/turn`, post({ text: "Am Sonntag?" }, guest))).text();
    const again = await start();
    expect(again.status).toBe(403);
    expect(await again.json()).toMatchObject({ error: { code: "guest_limit" } });
  });
});

describe("meeting somebody again", () => {
  let user: Awaited<ReturnType<typeof signedInUser>>;
  beforeAll(async () => {
    user = await signedInUser();
    await setPlan(user.user.id, "plus");
  });
  const json = async <T>(response: Promise<Response>) => (await response).json() as Promise<T>;
  const start = (body: unknown, headers = user.headers) => api("/api/talks", post(body, headers));
  const today = () => json<Today>(api("/api/today", { headers: user.headers }));
  const say = async (id: string, text: string) =>
    (await api(`/api/talks/${id}/turn`, post({ text }, user.headers))).text();
  const play = async (body: unknown) => {
    const talk = await json<Talk>(start(body));
    await say(talk.id, "Ich hätte gern zwei Franzbrötchen, bitte.");
    return json<Talk>(api(`/api/talks/${talk.id}/finish`, post({}, user.headers)));
  };

  it("goes on with the same person, who remembers what was said", async () => {
    const first = await play({ kind: "scene", sceneId: BAKERY, pace: "real" });
    expect(first.next).toMatchObject({ talkId: first.id, person: first.person });
    expect((await today()).next).toEqual(first.next);

    const second = await json<Talk>(start({ kind: "next", talkId: first.id }));
    expect(second).toMatchObject({
      kind: "scene",
      sceneId: null,
      after: first.id,
      person: first.person,
      pace: "real",
      next: null,
    });
    expect(second.briefing.title).toBe(SEQUELS[BAKERY]!.done.title);
    // Opened but not started: still worth offering
    expect((await today()).next?.talkId).toBe(first.id);

    const row = await env.DB.prepare("SELECT scene FROM talk WHERE id = ?")
      .bind(second.id)
      .first<{ scene: string }>();
    const scene = JSON.parse(row!.scene) as Scene;
    const before = await saidBefore(env.DB, user.user.id, scene);
    expect(before).toContain("Dein Gegenüber: Ich hätte gern zwei Franzbrötchen, bitte.");
    expect(talkPrompt(scene, second.person, "real", "A1", [], before)).toContain(before);
    expect(await saidBefore(env.DB, "somebody-else", scene)).toBe("");

    await say(second.id, "Guten Morgen! Sechs Brötchen, bitte.");
    expect((await today()).next).toBeNull();
  });

  it("goes on differently when something was left open", async () => {
    const first = await play({ kind: "scene", sceneId: BAKERY, pace: "patient" });
    await env.DB.prepare(
      "UPDATE talk SET review = json_set(review, '$.outcome', 'partly') WHERE id = ?",
    )
      .bind(first.id)
      .run();
    const second = await json<Talk>(start({ kind: "next", talkId: first.id }));
    expect(second.briefing.title).toBe(SEQUELS[BAKERY]!.open.title);
  });

  it("can have a third part", async () => {
    const first = await play({
      kind: "scene",
      sceneId: "hausverwaltung-heizung-kalt",
      pace: "real",
    });
    const second = await play({ kind: "next", talkId: first.id });
    expect(second.next?.title).toBe(SEQUELS["hausverwaltung-heizung-kalt/done"]!.done.title);
    const third = await play({ kind: "next", talkId: second.id });
    expect(third.person).toEqual(first.person);
    expect(third.next).toBeNull();
  });

  it("only goes on from one's own finished conversations", async () => {
    const first = await play({ kind: "scene", sceneId: BAKERY, pace: "real" });
    const other = await signedInUser();
    expect((await start({ kind: "next", talkId: first.id }, other.headers)).status).toBe(404);

    const running = await json<Talk>(
      start({ kind: "scene", sceneId: BAKERY, pace: "real" }, other.headers),
    );
    const used = async () =>
      (await json<Today>(api("/api/today", { headers: other.headers }))).allowance.talk.used;
    const before = await used();
    expect((await start({ kind: "next", talkId: running.id }, other.headers)).status).toBe(404);
    expect(await used()).toBe(before);
  });
});
