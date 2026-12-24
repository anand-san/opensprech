/**
 * People, built from circles, squares and triangles. Everything about a face
 * follows from the person's seed, gender, age and mood, so the same person
 * always looks the same, and nobody is a photo of anyone.
 */
import { motion, type MotionValue, useReducedMotion, useTransform } from "motion/react";
import { useId } from "react";

import type { Person } from "@/shared/api.ts";
import { pick, seeded } from "@/shared/random.ts";

const C = {
  blue: "var(--der)",
  red: "var(--die)",
  yellow: "var(--das)",
  paper: "var(--art-paper)",
  coal: "var(--art-coal)",
  stone: "var(--art-stone)",
};

const SKIN = [
  "oklch(0.88 0.045 65)",
  "oklch(0.83 0.065 62)",
  "oklch(0.74 0.08 58)",
  "oklch(0.62 0.085 52)",
  "oklch(0.47 0.065 48)",
];
const HAIR = {
  young: [
    "oklch(0.3 0.02 60)",
    "oklch(0.42 0.06 55)",
    "oklch(0.72 0.1 80)",
    "oklch(0.55 0.13 45)",
    "oklch(0.25 0.015 60)",
  ],
  older: ["oklch(0.86 0.008 85)", "oklch(0.74 0.01 85)", "oklch(0.93 0.006 85)"],
};

type Look = ReturnType<typeof lookOf>;

function lookOf(person: Pick<Person, "seed" | "gender" | "age" | "mood">) {
  const random = seeded(person.seed);
  const older = person.age >= 58;
  const female = person.gender === "female";
  const background = pick([C.blue, C.red, C.yellow, C.stone], random);
  const clothes = pick(
    [C.blue, C.red, C.yellow, C.coal, C.paper].filter((c) => c !== background),
    random,
  );
  return {
    background,
    clothes,
    trim: pick(
      [C.paper, C.yellow, C.coal, C.red].filter((c) => c !== clothes),
      random,
    ),
    skin: pick(SKIN, random),
    hair: pick(older ? HAIR.older : HAIR.young, random),
    head: pick(["round", "square", "egg"] as const, random),
    cut: female
      ? pick(["bob", "bun", "long", "curls", "crop"] as const, random)
      : older
        ? pick(["bald", "crop", "side", "bald"] as const, random)
        : pick(["crop", "side", "curls", "flat"] as const, random),
    glasses: random() < (older ? 0.65 : 0.28),
    beard: !female && random() < 0.38,
    outfit: pick(["collar", "stripes", "plain", "scarf"] as const, random),
    earrings: female && random() < 0.5,
  };
}

/** The color somebody stands in front of, and one that reads on it. */
export function stageOf(person: Pick<Person, "seed" | "gender" | "age" | "mood">) {
  const { background } = lookOf(person);
  const dark = background === C.blue || background === C.red;
  return { background, ink: dark ? "oklch(1 0 0)" : C.coal };
}

/** Brow angle, brow height and how the mouth curves, by mood. */
const MOODS: Record<string, { tilt: number; lift: number; smile: number }> = {
  freundlich: { tilt: -4, lift: 0, smile: 9 },
  "gut gelaunt": { tilt: -8, lift: -3, smile: 13 },
  gesprächig: { tilt: -6, lift: -2, smile: 10 },
  hilfsbereit: { tilt: -8, lift: -1, smile: 7 },
  neugierig: { tilt: -10, lift: -4, smile: 4 },
  ernst: { tilt: 0, lift: 2, smile: 0 },
  müde: { tilt: -12, lift: 3, smile: -2 },
  gestresst: { tilt: 10, lift: 2, smile: -4 },
  ungeduldig: { tilt: 13, lift: 3, smile: -5 },
  genervt: { tilt: 16, lift: 4, smile: -7 },
  verärgert: { tilt: 15, lift: 4, smile: -6 },
  trotzig: { tilt: 11, lift: 2, smile: -3 },
  verliebt: { tilt: -9, lift: -3, smile: 14 },
  liebevoll: { tilt: -7, lift: -1, smile: 10 },
  herzlich: { tilt: -7, lift: -2, smile: 12 },
  begeistert: { tilt: -9, lift: -5, smile: 14 },
  stolz: { tilt: -5, lift: -4, smile: 9 },
  hungrig: { tilt: -8, lift: 0, smile: 2 },
  überrascht: { tilt: -8, lift: -7, smile: 3 },
  aufgeregt: { tilt: -9, lift: -5, smile: 6 },
  erwartungsvoll: { tilt: -9, lift: -5, smile: 4 },
  "ein bisschen nervös": { tilt: -13, lift: -2, smile: 3 },
  unsicher: { tilt: -14, lift: 0, smile: -1 },
  gelangweilt: { tilt: 0, lift: 3, smile: -3 },
  still: { tilt: -8, lift: 2, smile: -2 },
  enttäuscht: { tilt: -14, lift: 2, smile: -6 },
  traurig: { tilt: -17, lift: 1, smile: -7 },
  verletzt: { tilt: -16, lift: 2, smile: -6 },
  "ein bisschen verletzt": { tilt: -14, lift: 1, smile: -3 },
};

export function Portrait({
  person,
  mouth,
  attentive = false,
  bare = false,
  className,
}: {
  person: Pick<Person, "seed" | "gender" | "age" | "mood">;
  /** How far the mouth is open, 0 to 1, while they talk. */
  mouth?: MotionValue<number>;
  /** Leaning in: they're listening to you. */
  attentive?: boolean;
  /** Without the background, for standing on a stage of the same color. */
  bare?: boolean;
  className?: string;
}) {
  const look = lookOf(person);
  const mood = MOODS[person.mood] ?? { tilt: 0, lift: 0, smile: 5 };
  const id = useId();
  const still = useReducedMotion();
  return (
    <svg
      viewBox="0 0 200 200"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden
      className={className}
    >
      <defs>
        <clipPath id={id}>
          <rect width="200" height="200" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        {!bare && <rect width="200" height="200" fill={look.background} />}
        <motion.g
          animate={{ y: attentive ? 3 : 0, rotate: attentive ? -2.5 : 0 }}
          transition={{ type: "spring", bounce: 0.2, visualDuration: 0.6 }}
          style={{ originX: 0.5, originY: 1 }}
        >
          <HairBehind look={look} />
          <Body look={look} />
          <rect x="86" y="118" width="28" height="36" fill={look.skin} />
          <path d="M86 130h28v8a40 40 0 0 1-28 0Z" fill="var(--art-shade)" />
          <Head look={look} />
          {look.beard && <Beard look={look} />}
          <Hair look={look} />
          {look.earrings && (
            <>
              <circle cx="61" cy="104" r="4.5" fill={C.yellow} />
              <circle cx="139" cy="104" r="4.5" fill={C.yellow} />
            </>
          )}
          <Eyes still={still ?? false} seed={person.seed} />
          <Brows mood={mood} color={look.hair} light={person.age >= 58} />
          {look.glasses && (
            <g fill="none" stroke={C.coal} strokeWidth="3.5">
              <circle cx="82" cy="88" r="13" />
              <circle cx="118" cy="88" r="13" />
              <path d="M95 88h10" />
            </g>
          )}
          <path d="M100 86v17h-7" fill="none" stroke="var(--art-shade)" strokeWidth="4" />
          <Mouth smile={mood.smile} open={mouth} beard={look.beard} />
        </motion.g>
      </g>
    </svg>
  );
}

function Head({ look }: { look: Look }) {
  const shape = {
    round: <circle cx="100" cy="88" r="42" />,
    square: <rect x="61" y="48" width="78" height="82" rx="20" />,
    egg: <path d="M100 44c26 0 40 18 40 40 0 28-18 48-40 48S60 112 60 84c0-22 14-40 40-40Z" />,
  }[look.head];
  const id = useId();
  return (
    <>
      <clipPath id={id}>{shape}</clipPath>
      <g fill={look.skin}>{shape}</g>
      {/* One side in shadow, as in a woodcut */}
      <rect
        x="100"
        y="40"
        width="50"
        height="100"
        fill="var(--art-shade)"
        clipPath={`url(#${id})`}
      />
    </>
  );
}

function HairBehind({ look }: { look: Look }) {
  if (look.cut === "long") return <path d="M52 86a48 48 0 0 1 96 0v72H52Z" fill={look.hair} />;
  if (look.cut === "bob") return <path d="M50 84a50 50 0 0 1 100 0v40H50Z" fill={look.hair} />;
  if (look.cut === "bun") return <circle cx="100" cy="34" r="19" fill={look.hair} />;
  if (look.cut === "curls") {
    return (
      <g fill={look.hair}>
        {[
          [62, 66],
          [74, 48],
          [100, 40],
          [126, 48],
          [138, 66],
          [56, 86],
          [144, 86],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="17" />
        ))}
      </g>
    );
  }
  return null;
}

function Hair({ look }: { look: Look }) {
  const { hair: fill } = look;
  switch (look.cut) {
    case "bald":
      return (
        <g fill={fill}>
          <circle cx="60" cy="86" r="9" />
          <circle cx="140" cy="86" r="9" />
        </g>
      );
    case "crop":
      return <path d="M57 82a43 43 0 0 1 86 0c-8-14-20-20-43-20s-35 6-43 20Z" fill={fill} />;
    case "side":
      return (
        <path
          d="M57 84c-2-30 18-44 45-44 24 0 42 16 41 42-10-4-20-14-26-22-14 12-36 18-60 24Z"
          fill={fill}
        />
      );
    case "flat":
      return <path d="M58 74V44h84v30c-10-8-24-10-42-10s-32 2-42 10Z" fill={fill} />;
    case "curls":
      return (
        <g fill={fill}>
          <circle cx="78" cy="54" r="14" />
          <circle cx="100" cy="50" r="15" />
          <circle cx="122" cy="54" r="14" />
        </g>
      );
    case "long":
    case "bob":
      return <path d="M54 90a46 48 0 0 1 92 0c-16-6-27-17-33-30-11 17-33 28-59 30Z" fill={fill} />;
    case "bun":
      return <path d="M58 82a42 42 0 0 1 84 0c-12-12-26-16-42-16s-30 4-42 16Z" fill={fill} />;
  }
}

function Beard({ look }: { look: Look }) {
  return (
    <path d="M62 98c2 32 20 40 38 40s36-8 38-40c-8 8-20 9-38 9s-30-1-38-9Z" fill={look.hair} />
  );
}

function Body({ look }: { look: Look }) {
  const id = useId();
  const shoulders = "M20 214c0-46 30-66 80-66s80 20 80 66Z";
  return (
    <>
      <clipPath id={id}>
        <path d={shoulders} />
      </clipPath>
      <path d={shoulders} fill={look.clothes} />
      <g clipPath={`url(#${id})`}>
        {look.outfit === "stripes" &&
          [160, 178, 196].map((y) => (
            <rect key={y} x="0" y={y} width="200" height="8" fill={look.trim} />
          ))}
        {look.outfit === "collar" && (
          <>
            <path d="M100 176 76 146h-14l26 44Z" fill={look.trim} />
            <path d="M100 176l24-30h14l-26 44Z" fill={look.trim} />
          </>
        )}
        <rect x="100" y="140" width="100" height="70" fill="var(--art-shade)" />
      </g>
      {look.outfit === "scarf" && (
        <rect x="72" y="138" width="56" height="18" rx="9" fill={look.trim} />
      )}
    </>
  );
}

function Eyes({ still, seed }: { still: boolean; seed: number }) {
  // Everybody blinks at their own rhythm
  const pause = 2.6 + (seed % 23) / 10;
  return (
    <motion.g
      fill={C.coal}
      // Relative to the eyes themselves: Motion measures from the shape's own box
      style={{ originX: 0.5, originY: 0.5 }}
      animate={still ? undefined : { scaleY: [1, 1, 0.1, 1] }}
      transition={{ duration: 0.22, times: [0, 0.2, 0.6, 1], repeat: Infinity, repeatDelay: pause }}
    >
      <circle cx="82" cy="88" r="5" />
      <circle cx="118" cy="88" r="5" />
    </motion.g>
  );
}

function Brows({
  mood,
  color,
  light,
}: {
  mood: { tilt: number; lift: number };
  color: string;
  light: boolean;
}) {
  const y = 69 + mood.lift;
  return (
    <g fill={light ? "oklch(0.55 0.01 85)" : color}>
      <rect x="72" y={y} width="20" height="5" transform={`rotate(${mood.tilt} 82 ${y})`} />
      <rect x="108" y={y} width="20" height="5" transform={`rotate(${-mood.tilt} 118 ${y})`} />
    </g>
  );
}

function Mouth({
  smile,
  open,
  beard,
}: {
  smile: number;
  open: MotionValue<number> | undefined;
  beard: boolean;
}) {
  const color = beard ? C.red : C.coal;
  if (!open) return <ClosedMouth smile={smile} color={color} />;
  return <OpenMouth smile={smile} open={open} color={color} />;
}

const curve = (smile: number) => `M86 115q14 ${smile} 28 0`;

function ClosedMouth({ smile, color }: { smile: number; color: string }) {
  return <path d={curve(smile)} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" />;
}

function OpenMouth({
  smile,
  open,
  color,
}: {
  smile: number;
  open: MotionValue<number>;
  color: string;
}) {
  const ry = useTransform(open, (v) => v * 10);
  const line = useTransform(open, (v) => (v > 0.08 ? 0 : 1));
  return (
    <>
      <motion.path
        d={curve(smile)}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        style={{ opacity: line }}
      />
      <motion.ellipse cx="100" cy="117" rx="11" ry={ry} fill={C.coal} />
    </>
  );
}
