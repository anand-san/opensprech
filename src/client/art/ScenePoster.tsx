/**
 * A little poster for every scene: one object, a few flat shapes, five ways to
 * color it. Drawn on a 160 by 120 sheet.
 */
import type { ReactNode } from "react";

import { cn } from "@/design-system";
import { hash } from "@/shared/random.ts";

interface Inks {
  bg: string;
  /** The object. */
  a: string;
  /** What stands out. */
  b: string;
  /** What supports it. */
  c: string;
}

const [blue, red, yellow, paper, coal] = [
  "var(--der)",
  "var(--die)",
  "var(--das)",
  "var(--art-paper)",
  "var(--art-coal)",
] as const;

const SCHEMES: Inks[] = [
  { bg: paper, a: coal, b: red, c: blue },
  { bg: blue, a: paper, b: yellow, c: red },
  { bg: yellow, a: coal, b: red, c: paper },
  { bg: red, a: paper, b: yellow, c: coal },
  { bg: coal, a: paper, b: red, c: yellow },
];

const MOTIFS: Record<string, (i: Inks) => ReactNode> = {
  cup: ({ a, b, c, bg }) => (
    <>
      <circle cx="104" cy="66" r="15" fill="none" stroke={a} strokeWidth="8" />
      <path d="M52 46h52v22a26 26 0 0 1-52 0Z" fill={a} />
      <rect x="44" y="98" width="68" height="7" fill={b} />
      <path d="M66 36q-6-8 0-16M82 36q-6-8 0-16" stroke={c} strokeWidth="5" fill="none" />
      <rect x="52" y="46" width="52" height="6" fill={bg} opacity="0.35" />
    </>
  ),
  bread: ({ a, b, c }) => (
    <>
      <path d="M32 84a48 40 0 0 1 96 0Z" fill={b} />
      <rect x="32" y="84" width="96" height="14" fill={a} />
      {[56, 76, 96].map((x) => (
        <path key={x} d={`M${x} 74l12-20`} stroke={c} strokeWidth="6" />
      ))}
    </>
  ),
  bottle: ({ a, b, c }) => (
    <>
      <path d="M68 20h16v18l10 16v50H58V54l10-16Z" fill={a} />
      <rect x="58" y="64" width="36" height="22" fill={b} />
      <circle cx="118" cy="88" r="16" fill={c} />
      <rect x="68" y="14" width="16" height="8" fill={b} />
    </>
  ),
  basket: ({ a, b, c }) => (
    <>
      <circle cx="64" cy="48" r="16" fill={b} />
      <path d="M86 58l16-36 16 36Z" fill={c} />
      <path d="M34 58h92l-12 44H46Z" fill={a} />
      <path d="M44 74h72" stroke={b} strokeWidth="5" />
    </>
  ),
  fork: ({ a, b, c }) => (
    <>
      <circle cx="80" cy="60" r="38" fill={a} />
      <circle cx="80" cy="60" r="24" fill={b} />
      <path d="M26 20v24a8 8 0 0 0 16 0V20M34 20v84" stroke={c} strokeWidth="6" fill="none" />
      <path d="M126 104V20q14 16 0 44" stroke={c} strokeWidth="6" fill={c} />
    </>
  ),
  stairs: ({ a, b, c }) => (
    <>
      <path d="M24 104V88h28V70h28V52h28V34h28v70Z" fill={a} />
      <circle cx="66" cy="44" r="14" fill={b} />
      <path d="M24 72 108 14" stroke={c} strokeWidth="6" />
    </>
  ),
  parcel: ({ a, b, c }) => (
    <>
      <rect x="40" y="36" width="80" height="66" fill={a} />
      <rect x="73" y="36" width="14" height="66" fill={b} />
      <path d="M40 36 52 18h56l12 18Z" fill={c} />
    </>
  ),
  sound: ({ a, b, c }) => (
    <>
      <path d="M36 46h20l26-22v72L56 74H36Z" fill={a} />
      <path d="M94 42a26 26 0 0 1 0 36" stroke={b} strokeWidth="8" fill="none" />
      <path d="M108 28a46 46 0 0 1 0 64" stroke={c} strokeWidth="8" fill="none" />
    </>
  ),
  bin: ({ a, b, c }) => (
    <>
      {[
        [26, b],
        [64, a],
        [102, c],
      ].map(([x, fill]) => (
        <g key={x} fill={fill as string}>
          <path d={`M${x} 48h32l-4 54H${Number(x) + 4}Z`} />
          <rect x={Number(x) - 2} y="34" width="36" height="9" />
        </g>
      ))}
    </>
  ),
  house: ({ a, b, c }) => (
    <>
      <path d="M80 14 130 56H30Z" fill={b} />
      <rect x="42" y="56" width="76" height="48" fill={a} />
      <rect x="72" y="74" width="16" height="30" fill={c} />
      <rect x="52" y="66" width="12" height="12" fill={c} />
      <rect x="96" y="66" width="12" height="12" fill={c} />
    </>
  ),
  alarm: ({ a, b, c }) => (
    <>
      <circle cx="80" cy="60" r="30" fill={a} />
      <circle cx="80" cy="60" r="13" fill={b} />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((r) => (
        <rect
          key={r}
          x="76"
          y="12"
          width="8"
          height="12"
          fill={c}
          transform={`rotate(${r} 80 60)`}
        />
      ))}
    </>
  ),
  radiator: ({ a, b, c }) => (
    <>
      {[38, 56, 74, 92, 110].map((x) => (
        <rect key={x} x={x} y="42" width="13" height="58" rx="6" fill={a} />
      ))}
      <rect x="32" y="56" width="98" height="6" fill={b} />
      <path
        d="M50 32q8-8 0-18M78 32q8-8 0-18M106 32q8-8 0-18"
        stroke={c}
        strokeWidth="5"
        fill="none"
      />
    </>
  ),
  train: ({ a, b, c, bg }) => (
    <>
      <path d="M0 94V34h92q36 0 48 36v24Z" fill={a} />
      <path d="M94 46h6q20 0 28 22H94Z" fill={c} />
      <rect x="12" y="46" width="28" height="22" fill={bg} />
      <rect x="52" y="46" width="28" height="22" fill={bg} />
      <rect x="0" y="78" width="140" height="7" fill={b} />
      <rect x="0" y="102" width="160" height="5" fill={c} />
    </>
  ),
  ticket: ({ a, b, c, bg }) => (
    <g transform="rotate(-10 80 60)">
      <rect x="28" y="34" width="104" height="52" fill={a} />
      <circle cx="28" cy="60" r="9" fill={bg} />
      <circle cx="132" cy="60" r="9" fill={bg} />
      <circle cx="60" cy="60" r="13" fill={b} />
      <path d="M86 48h30M86 60h30M86 72h18" stroke={c} strokeWidth="6" />
    </g>
  ),
  sign: ({ a, b, c }) => (
    <>
      <rect x="76" y="12" width="8" height="96" fill={a} />
      <path d="M36 22h64l16 14-16 14H36Z" fill={b} />
      <path d="M124 58H64L48 72l16 14h60Z" fill={c} />
    </>
  ),
  car: ({ a, b, c, bg }) => (
    <>
      <path d="M50 58 64 32h36l18 26Z" fill={c} />
      <rect x="24" y="56" width="112" height="28" rx="6" fill={a} />
      <circle cx="50" cy="86" r="14" fill={b} />
      <circle cx="110" cy="86" r="14" fill={b} />
      <circle cx="50" cy="86" r="5" fill={bg} />
      <circle cx="110" cy="86" r="5" fill={bg} />
    </>
  ),
  bag: ({ a, b, c }) => (
    <>
      <path d="M62 36a18 18 0 0 1 36 0" stroke={c} strokeWidth="7" fill="none" />
      <path d="M46 52a18 18 0 0 1 18-18h32a18 18 0 0 1 18 18v50H46Z" fill={a} />
      <rect x="58" y="66" width="44" height="26" fill={b} />
      <circle cx="80" cy="66" r="5" fill={c} />
    </>
  ),
  pill: ({ a, b, c }) => (
    <>
      <g transform="rotate(-35 80 60)">
        <path d="M80 42h26a18 18 0 0 1 0 36H80Z" fill={b} />
        <path d="M80 42H54a18 18 0 0 0 0 36h26Z" fill={a} />
      </g>
      <circle cx="122" cy="92" r="13" fill={c} />
      <circle cx="40" cy="28" r="9" fill={c} />
    </>
  ),
  tooth: ({ a, b, c }) => (
    <>
      <path
        d="M50 46a30 26 0 0 1 60 0c0 24-8 24-10 56H88L80 78l-8 24H60c-2-32-10-32-10-56Z"
        fill={a}
      />
      <circle cx="124" cy="34" r="11" fill={b} />
      <path d="M36 72l6 14 14 6-14 6-6 14-6-14-14-6 14-6Z" fill={c} transform="translate(0 -52)" />
    </>
  ),
  heart: ({ a, b, c }) => (
    <>
      <path d="M80 100 44 62a21 21 0 0 1 36-20 21 21 0 0 1 36 20Z" fill={b} />
      <path d="M14 66h40l10-18 14 34 10-16h58" stroke={a} strokeWidth="6" fill="none" />
      <circle cx="124" cy="28" r="10" fill={c} />
    </>
  ),
  stamp: ({ a, b, c }) => (
    <>
      <circle cx="80" cy="30" r="16" fill={a} />
      <path d="M72 42h16l6 26H66Z" fill={a} />
      <rect x="44" y="66" width="72" height="16" fill={b} />
      <rect x="44" y="92" width="72" height="7" fill={c} />
    </>
  ),
  coin: ({ a, b, c }) => (
    <>
      <circle cx="98" cy="58" r="30" fill={c} />
      <circle cx="66" cy="64" r="34" fill={a} />
      <path d="M80 50a17 17 0 1 0 0 28M44 60h26M44 69h22" stroke={b} strokeWidth="6" fill="none" />
    </>
  ),
  letter: ({ a, b, c }) => (
    <>
      <rect x="32" y="32" width="96" height="62" fill={a} />
      <path d="M32 32h96L80 70Z" fill={b} />
      <circle cx="80" cy="68" r="9" fill={c} />
    </>
  ),
  gift: ({ a, b, c }) => (
    <>
      <rect x="44" y="52" width="72" height="50" fill={a} />
      <rect x="38" y="40" width="84" height="16" fill={c} />
      <rect x="73" y="40" width="14" height="62" fill={b} />
      <path d="M80 40 56 18v22ZM80 40l24-22v22Z" fill={b} />
    </>
  ),
  door: ({ a, b, c }) => (
    <>
      <rect x="50" y="16" width="56" height="88" fill={a} />
      <path d="M50 16 88 28v88L50 104Z" fill={b} />
      <circle cx="80" cy="68" r="4" fill={a} />
      <rect x="24" y="104" width="112" height="5" fill={c} />
    </>
  ),
  briefcase: ({ a, b, c }) => (
    <>
      <path d="M64 40V26h32v14" stroke={c} strokeWidth="7" fill="none" />
      <rect x="32" y="40" width="96" height="58" fill={a} />
      <rect x="32" y="62" width="96" height="7" fill={b} />
      <rect x="72" y="56" width="16" height="18" fill={c} />
    </>
  ),
  lock: ({ a, b, c }) => (
    <>
      <path d="M60 54V40a20 20 0 0 1 40 0v14" stroke={c} strokeWidth="9" fill="none" />
      <rect x="46" y="52" width="68" height="52" fill={a} />
      <circle cx="80" cy="72" r="8" fill={b} />
      <path d="M80 72l8 22H72Z" fill={b} />
    </>
  ),
  dumbbell: ({ a, b, c }) => (
    <g transform="rotate(-18 80 60)">
      <rect x="40" y="55" width="80" height="10" fill={c} />
      <rect x="36" y="34" width="16" height="52" fill={a} />
      <rect x="108" y="34" width="16" height="52" fill={a} />
      <rect x="22" y="44" width="12" height="32" fill={b} />
      <rect x="126" y="44" width="12" height="32" fill={b} />
    </g>
  ),
  ball: ({ a, b, c }) => (
    <>
      <circle cx="80" cy="58" r="36" fill={a} />
      <path d="M80 42l15 11-6 18H71l-6-18Z" fill={b} />
      <path
        d="M80 42V22M95 53l18-7M89 71l12 16M71 71 59 87M65 53l-18-7"
        stroke={b}
        strokeWidth="4"
      />
      <rect x="30" y="100" width="100" height="6" fill={c} />
    </>
  ),
  wave: ({ a, b, c }) => (
    <>
      <circle cx="108" cy="36" r="16" fill={b} />
      <path d="M44 62 92 48l10 10-44 16Z" fill={c} />
      {[74, 90, 106].map((y) => (
        <path
          key={y}
          d={`M0 ${y}q10-12 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0`}
          stroke={a}
          strokeWidth="7"
          fill="none"
        />
      ))}
    </>
  ),
  book: ({ a, b, c }) => (
    <>
      <path d="M80 34Q58 20 28 28v66q30-8 52 6Z" fill={a} />
      <path d="M80 34q22-14 52-6v66q-30-8-52 6Z" fill={b} />
      <path d="M40 46q16-2 28 4M40 62q16-2 28 4" stroke={c} strokeWidth="5" fill="none" />
    </>
  ),
  glass: ({ a, b, c }) => (
    <>
      <path d="M36 24h40l-16 34v34h14v8H38v-8h14V58Z" fill={a} />
      <path d="M43 38h26l-9 18h-8Z" fill={b} />
      <g transform="translate(48 0)">
        <path d="M36 24h40l-16 34v34h14v8H38v-8h14V58Z" fill={c} />
      </g>
    </>
  ),
  chat: ({ a, b, c }) => (
    <>
      <path d="M24 22h72v46H52L36 84V68H24Z" fill={a} />
      <path d="M66 52h70v42h-12v14l-16-14H66Z" fill={b} />
      <circle cx="86" cy="73" r="5" fill={c} />
      <circle cx="101" cy="73" r="5" fill={c} />
      <circle cx="116" cy="73" r="5" fill={c} />
    </>
  ),
  sun: ({ a, b, c }) => (
    <>
      <path d="M44 72a36 36 0 0 1 72 0Z" fill={b} />
      <rect x="20" y="78" width="120" height="8" fill={a} />
      <rect x="36" y="94" width="88" height="6" fill={c} />
      {[-60, -30, 0, 30, 60].map((r) => (
        <rect
          key={r}
          x="77"
          y="14"
          width="6"
          height="14"
          fill={c}
          transform={`rotate(${r} 80 72)`}
        />
      ))}
    </>
  ),
  tap: ({ a, b, c }) => (
    <>
      <path d="M28 46h60a18 18 0 0 1 18 18v8H88v-4a5 5 0 0 0-5-5H28Z" fill={a} />
      <rect x="52" y="26" width="28" height="8" fill={b} />
      <rect x="62" y="32" width="8" height="16" fill={b} />
      <path d="M97 78q12 18 0 26-12-8 0-26Z" fill={c} />
    </>
  ),
  bike: ({ a, b, c }) => (
    <>
      <circle cx="48" cy="78" r="24" fill="none" stroke={a} strokeWidth="7" />
      <circle cx="114" cy="78" r="24" fill="none" stroke={a} strokeWidth="7" />
      <path
        d="M48 78 68 42h34l12 36M68 42l14 36h-34M82 78l20-36"
        stroke={b}
        strokeWidth="6"
        fill="none"
      />
      <path d="M58 36h18M98 42l-4-14h14" stroke={c} strokeWidth="6" fill="none" />
    </>
  ),
  key: ({ a, b, c }) => (
    <>
      <circle cx="52" cy="60" r="25" fill={a} />
      <circle cx="52" cy="60" r="10" fill={b} />
      <rect x="74" y="54" width="62" height="12" fill={a} />
      <rect x="112" y="64" width="9" height="16" fill={c} />
      <rect x="127" y="64" width="9" height="22" fill={c} />
    </>
  ),
  shirt: ({ a, b, c }) => (
    <>
      <path d="M58 24 28 42l10 20 14-8v50h56V54l14 8 10-20-30-18a22 14 0 0 1-44 0Z" fill={a} />
      <circle cx="94" cy="76" r="11" fill={b} />
      <circle cx="104" cy="62" r="5" fill={c} />
    </>
  ),
  scissors: ({ a, b, c }) => (
    <>
      <path d="M58 84 104 18M102 84 56 18" stroke={a} strokeWidth="9" />
      <circle cx="50" cy="92" r="13" fill="none" stroke={b} strokeWidth="8" />
      <circle cx="110" cy="92" r="13" fill="none" stroke={b} strokeWidth="8" />
      <circle cx="80" cy="51" r="5" fill={c} />
    </>
  ),
  bulb: ({ a, b, c }) => (
    <>
      <circle cx="80" cy="48" r="30" fill={b} />
      <path d="M66 70h28v14H66Z" fill={b} />
      <rect x="66" y="86" width="28" height="7" fill={a} />
      <rect x="70" y="97" width="20" height="7" fill={a} />
      <path d="M70 48l10 12 10-12" stroke={c} strokeWidth="5" fill="none" />
    </>
  ),
  wifi: ({ a, b, c }) => (
    <>
      <path d="M28 52a74 74 0 0 1 104 0" stroke={c} strokeWidth="10" fill="none" />
      <path d="M46 70a48 48 0 0 1 68 0" stroke={a} strokeWidth="10" fill="none" />
      <circle cx="80" cy="92" r="11" fill={b} />
      <path d="M118 78l18 18M136 78l-18 18" stroke={b} strokeWidth="7" />
    </>
  ),
  phone: ({ a, b, c }) => (
    <>
      <rect x="54" y="12" width="52" height="96" rx="8" fill={a} />
      <rect x="61" y="24" width="38" height="58" fill={b} />
      <circle cx="80" cy="95" r="6" fill={c} />
      <path
        d="M116 42a24 24 0 0 1 0 32M44 42a24 24 0 0 0 0 32"
        stroke={c}
        strokeWidth="6"
        fill="none"
      />
    </>
  ),
  calendar: ({ a, b, c }) => (
    <>
      <rect x="38" y="28" width="84" height="74" fill={a} />
      <rect x="38" y="28" width="84" height="18" fill={b} />
      <rect x="54" y="18" width="7" height="18" fill={c} />
      <rect x="99" y="18" width="7" height="18" fill={c} />
      <circle cx="98" cy="80" r="11" fill={b} />
      <path d="M50 60h14M74 60h14M50 78h14M74 78h8" stroke={c} strokeWidth="6" />
    </>
  ),
  /** Two who overlap. */
  pair: ({ a, b, c }) => (
    <>
      <circle cx="62" cy="60" r="34" fill={a} />
      <circle cx="98" cy="60" r="34" fill={b} />
      <path d="M80 31.2a34 34 0 0 1 0 57.6 34 34 0 0 1 0-57.6Z" fill={c} />
    </>
  ),
  candle: ({ a, b, c }) => (
    <>
      <circle cx="80" cy="34" r="26" fill={c} opacity="0.35" />
      <path d="M80 14q14 16 0 32-14-16 0-32Z" fill={b} />
      <rect x="70" y="50" width="20" height="44" fill={a} />
      <rect x="46" y="94" width="68" height="8" fill={b} />
      <path d="M24 44h24v14a12 12 0 0 1-24 0ZM112 44h24v14a12 12 0 0 1-24 0Z" fill={a} />
      <path d="M36 68v30M124 68v30" stroke={a} strokeWidth="5" />
      <path d="M26 102h20M114 102h20" stroke={c} strokeWidth="6" />
    </>
  ),
  sofa: ({ a, b, c }) => (
    <>
      <rect x="38" y="34" width="84" height="44" rx="8" fill={a} />
      <path d="M22 54h18v24h80V54h18v44H22Z" fill={b} />
      <rect x="54" y="50" width="22" height="22" transform="rotate(-12 65 61)" fill={c} />
      <path d="M34 98v10M126 98v10" stroke={a} strokeWidth="7" />
    </>
  ),
  dishes: ({ a, b, c }) => (
    <>
      <path d="M36 94h88l-10 10H46Z" fill={a} />
      <path d="M42 80h76l-9 10H51Z" fill={b} />
      <path d="M36 66h88l-10 10H46Z" fill={a} />
      <path d="M60 32h36v18a14 14 0 0 1-14 14h-8a14 14 0 0 1-14-14Z" fill={c} />
      <path d="M96 38h6a8 8 0 0 1 0 16h-6" stroke={c} strokeWidth="5" fill="none" />
      <circle cx="130" cy="34" r="9" fill={b} />
      <circle cx="32" cy="44" r="6" fill={b} />
    </>
  ),
  suitcase: ({ a, b, c }) => (
    <>
      <path d="M64 36V20h32v16" stroke={c} strokeWidth="7" fill="none" />
      <rect x="32" y="36" width="96" height="64" rx="6" fill={a} />
      <path d="M50 36v64M110 36v64" stroke={b} strokeWidth="8" />
      <circle cx="80" cy="68" r="13" fill={c} />
    </>
  ),
  umbrella: ({ a, b, c }) => (
    <>
      <path d="M32 62a48 44 0 0 1 96 0Z" fill={a} />
      <path d="M64 62a16 44 0 0 1 32 0Z" fill={b} />
      <path d="M80 62v32a9 9 0 0 0 18 0" stroke={a} strokeWidth="6" fill="none" />
      <path d="M34 78l-6 14M52 84l-6 14M118 78l-6 14M136 84l-6 14" stroke={c} strokeWidth="5" />
    </>
  ),
  /** It had a crack. */
  mended: ({ a, b, c }) => (
    <>
      <path d="M80 104 38 60a24 24 0 0 1 42-22 24 24 0 0 1 42 22Z" fill={b} />
      <path d="M80 36 70 54l18 10-14 16 8 22" stroke={a} strokeWidth="5" fill="none" />
      <path d="M62 60l14 10M84 78l18-8M66 86l16 2" stroke={c} strokeWidth="5" />
    </>
  ),
};

export function ScenePoster({
  motif,
  seed,
  className,
}: {
  motif: string;
  /** Same seed, same colors. */
  seed: string;
  className?: string;
}) {
  const inks = SCHEMES[hash(seed) % SCHEMES.length]!;
  const draw = MOTIFS[motif] ?? MOTIFS.chat!;
  return (
    <svg
      viewBox="0 0 160 120"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className={cn("block bg-fill", className)}
    >
      <rect width="160" height="120" fill={inks.bg} />
      {draw(inks)}
    </svg>
  );
}

export const MOTIF_NAMES = Object.keys(MOTIFS);
