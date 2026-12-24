/** Who's waiting on the front page. A guest meets exactly the person they picked. */
import type { Level, Person } from "../api.ts";
import type { ExamId } from "./exams.ts";

export const DOORSTEP: {
  sceneId: string;
  level: Level;
  title: string;
  text: string;
  person: Person;
}[] = [
  {
    sceneId: "baeckerei-morgens",
    level: "A1",
    title: "In der Bäckerei",
    text: "What you wanted is sold out, and there's a queue behind you.",
    person: {
      name: "Murat Demir",
      role: "Verkäufer in der Bäckerei",
      gender: "male",
      age: 41,
      mood: "gut gelaunt",
      seed: 7932,
    },
  },
  {
    sceneId: "paket-beim-nachbarn",
    level: "A2",
    title: "Paket beim Nachbarn",
    text: "Your parcel is next door. Getting it takes a little small talk.",
    person: {
      name: "Bernd Schröder",
      role: "Nachbar aus dem 2. Stock",
      gender: "male",
      age: 64,
      mood: "hilfsbereit",
      seed: 1222,
    },
  },
  {
    sceneId: "hausverwaltung-heizung-kalt",
    level: "B1",
    title: "Die Heizung ist kalt",
    text: "It's December, your heating is off, and you have to call.",
    person: {
      name: "Katrin Neumann",
      role: "Sachbearbeiterin der Hausverwaltung",
      gender: "female",
      age: 52,
      mood: "ernst",
      seed: 53,
    },
  },
  {
    sceneId: "hausarzt-neuer-termin",
    level: "A2",
    title: "Ein Termin beim Hausarzt",
    text: "You need a doctor this week. They're hardly taking anyone new.",
    person: {
      name: "Jana Kowalski",
      role: "Mitarbeiterin an der Anmeldung der Hausarztpraxis",
      gender: "female",
      age: 31,
      mood: "gestresst",
      seed: 24,
    },
  },
  {
    sceneId: "buergeramt-anmeldung",
    level: "B1",
    title: "Anmeldung im Bürgeramt",
    text: "You've waited weeks for this appointment, and two dates don't match.",
    person: {
      name: "Thomas Albrecht",
      role: "Sachbearbeiter im Bürgeramt",
      gender: "male",
      age: 60,
      mood: "müde",
      seed: 67,
    },
  },
];

/** The person who waits in a scene on the front page. */
export function doorOf(sceneId: string) {
  const door = DOORSTEP.find((d) => d.sceneId === sceneId);
  if (!door) throw new Error(`Nobody waits in ${sceneId}`);
  return door;
}

/** Until somebody says which exam they're taking. */
export const EXAM_OF_LEVEL: Record<Level, ExamId> = {
  A1: "goethe-a1",
  A2: "goethe-a2",
  B1: "goethe-b1",
  B2: "goethe-b2",
};

export interface ExamTask {
  examId: ExamId;
  partId: string;
  promptId: string;
}

/** The task behind "I have a speaking exam": always one with a partner, so it starts with somebody talking. */
export const EXAM_DOOR: Record<ExamId, ExamTask> = {
  "goethe-a1": { examId: "goethe-a1", partId: "vorstellen", promptId: "vorstellen" },
  "goethe-a2": { examId: "goethe-a2", partId: "planen", promptId: "fahrrad" },
  "goethe-b1": { examId: "goethe-b1", partId: "planen", promptId: "abschied" },
  "goethe-b2": { examId: "goethe-b2", partId: "diskussion", promptId: "vier-tage" },
  "telc-b1": { examId: "telc-b1", partId: "planen", promptId: "sommerfest" },
  dtz: { examId: "dtz", partId: "planen", promptId: "lerngruppe" },
};
