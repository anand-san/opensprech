/** Who's waiting on the front page. A guest meets exactly the person they picked. */
import type { Level, Person } from "../api.ts";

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
];
