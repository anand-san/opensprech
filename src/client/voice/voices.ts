/** Which of the device's German voices plays whom. */
import type { Person } from "@/shared/api.ts";

const FEMALE =
  /anna|petra|helena|katja|hedda|marlene|vicki|amala|louisa|maja|tanja|gisela|elke|klara|seraphina|shelley|sandy|flo\b|grandma|female|google deutsch/i;
const MALE =
  /markus|viktor|yannick|martin|conrad|stefan|hans|daniel|killian|bernd|christoph|florian|kasper|klaus|ralf|eddy|reed|rocko|grandpa|\bmale/i;
/** Voices that sound like a person, roughly in order. */
const NATURAL = /natural|online|premium|neural|siri/i;
const GOOD = /enhanced|erweitert/i;
const ROBOTIC = /eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|espeak|compact/i;

export function quality(voice: Pick<SpeechSynthesisVoice, "name" | "voiceURI">): number {
  const id = `${voice.name} ${voice.voiceURI}`;
  if (NATURAL.test(id)) return 4;
  if (GOOD.test(id)) return 3;
  if (/google/i.test(id)) return 2;
  if (ROBOTIC.test(id)) return 0;
  return 1;
}

export function germanVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === "undefined") return [];
  return speechSynthesis
    .getVoices()
    .filter((v) => /^de([-_]|$)/i.test(v.lang))
    .sort((a, b) => quality(b) - quality(a) || a.name.localeCompare(b.name));
}

/** Chrome fills the list a moment after the page loads. */
export async function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const now = germanVoices();
  if (now.length || typeof speechSynthesis === "undefined") return now;
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      speechSynthesis.removeEventListener("voiceschanged", done);
      resolve(germanVoices());
    };
    const timer = setTimeout(done, 1200);
    speechSynthesis.addEventListener("voiceschanged", done);
  });
}

export function genderOfVoice(voice: Pick<SpeechSynthesisVoice, "name">): "male" | "female" | null {
  if (MALE.test(voice.name)) return "male";
  return FEMALE.test(voice.name) ? "female" : null;
}

/** The same person always gets the same voice: the best that fits, varied where several are equally good. */
export function voiceFor<V extends Pick<SpeechSynthesisVoice, "name" | "voiceURI">>(
  voices: V[],
  person: Pick<Person, "gender" | "seed">,
): V | undefined {
  const fits = voices.filter((v) => genderOfVoice(v) === person.gender);
  const pool = fits.length ? fits : voices;
  const best = Math.max(...pool.map(quality));
  const top = pool.filter((v) => quality(v) === best);
  return top[person.seed % top.length];
}

/** Age and temper in the voice, kept subtle: pitch far from 1 sounds like a cartoon. */
export function pitchFor(
  person: Pick<Person, "gender" | "age" | "seed">,
  voice: Pick<SpeechSynthesisVoice, "name"> | undefined,
): number {
  const age = person.age >= 60 ? -0.06 : person.age < 30 ? 0.05 : 0;
  const own = ((person.seed % 7) - 3) * 0.015;
  // No voice of the right gender on this device: move the one there is
  const actual = voice ? genderOfVoice(voice) : null;
  const swap = actual && actual !== person.gender ? (person.gender === "male" ? -0.3 : 0.25) : 0;
  return Math.round((1 + age + own + swap) * 100) / 100;
}
