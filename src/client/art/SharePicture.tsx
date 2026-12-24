/**
 * The picture that comes with a shared link, 1200 by 630. Chats show it about a
 * third as wide, so nothing in it is small. Not part of the app: `npm run og`
 * draws public/og.png from it.
 */
import { DOORSTEP } from "@/shared/content/doorstep.ts";

import { Portrait } from "./Portrait.tsx";
import { Wordmark } from "./Wordmark.tsx";

/** Two of the three people on the front page. */
const PEOPLE = ["hausverwaltung-heizung-kalt", "baeckerei-morgens"].map(
  (scene) => DOORSTEP.find((d) => d.sceneId === scene)!.person,
);

export function SharePicture() {
  return (
    <div className="light flex h-[630px] w-[1200px] bg-canvas text-ink">
      <div className="flex flex-1 flex-col justify-between py-[52px] pl-[60px]">
        <Wordmark className="h-[84px] self-start" />
        <p
          className="font-display font-semibold tracking-tight"
          style={{ fontSize: 84, lineHeight: 1 }}
        >
          Say it wrong here.
          <br />
          Get it right out there.
        </p>
        <p className="font-display font-medium" style={{ fontSize: 45, lineHeight: 1.18 }}>
          Practise speaking German,
          <br />
          out loud, with an AI. Free to start.
        </p>
      </div>
      <div className="grid w-[315px] grid-rows-2">
        {PEOPLE.map((person) => (
          <Portrait key={person.seed} person={person} className="size-[315px]" />
        ))}
      </div>
    </div>
  );
}
