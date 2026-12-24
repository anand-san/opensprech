/** A line with nobody on it, for the dev server's scripted mode (AI_MODE "fake") and e2e tests. */
import type { Dial, LineEvent } from "./line.ts";

const TALK: [role: "partner" | "learner", text: string][] = [
  ["partner", "Hausverwaltung Berger, guten Tag. Was kann ich für Sie tun?"],
  ["learner", "Guten Tag, ich rufe an, weil meine Heizung ist kaputt seit drei Tage."],
  ["partner", "Oh, das ist natürlich nicht schön. Passt es morgen zwischen acht und zwölf?"],
  ["learner", "Ich habe nicht Zeit am Morgen, aber am Nachmittag."],
  ["partner", "Gut, dann am Nachmittag. Auf Wiederhören!"],
];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const dialNobody: Dial = async (_url, on) => {
  let up = true;
  const script = [...TALK];
  let at = 0;
  const say = (event: LineEvent) => up && on(event);
  await pause(300);
  void (async () => {
    await pause(200);
    for (const [turn, [role, text]] of script.entries()) {
      at = turn;
      say({ type: "speech", role, on: true });
      if (role === "partner") say({ type: "says", text, turn });
      for (let word = 1; word <= 8; word++) {
        await pause(180);
        say({ type: "loudness", level: role === "partner" ? 0.3 + (word % 3) * 0.3 : 0 });
        const half = text
          .split(" ")
          .slice(0, word * 2)
          .join(" ");
        say({ type: "heard", role, text: half.toLowerCase(), final: false });
      }
      say({ type: "loudness", level: 0 });
      say({ type: "speech", role, on: false });
      say({ type: "heard", role, text, final: true });
      // Time to tap something before the learner goes on
      await pause(role === "partner" && turn > 0 ? 1800 : 900);
    }
    say({ type: "over", dropped: false });
  })();
  return {
    mute: () => {},
    tell: () => {},
    silence: () => {},
    // "Wie bitte?", and the learner says it again
    say: (text) => {
      const last = script.slice(0, at + 1).findLast(([role]) => role === "learner");
      script.splice(at + 1, 0, ["partner", text], ...(last ? [last] : []));
    },
    hangUp: () => {
      up = false;
    },
  };
};
