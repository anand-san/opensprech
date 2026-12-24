/** A page of a tear-off calendar, for the day that counts. In German, like the one in the kitchen. */
import { cn } from "@/design-system";

const part = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00`).toLocaleDateString("de-DE", options);

/** `poster`: with a wall behind it and everything written out, for a big picture. */
export function DateLeaf({
  day,
  poster = false,
  className,
}: {
  day: string;
  poster?: boolean;
  className?: string;
}) {
  const number = part(day, { day: "numeric" }).replace(".", "");
  const text = { textAnchor: "middle", dominantBaseline: "central" } as const;
  if (!poster) {
    return (
      <svg viewBox="0 0 56 56" aria-hidden className={cn("shrink-0", className)}>
        <rect width="56" height="56" fill="var(--art-paper)" />
        <rect width="56" height="13" fill="var(--die)" />
        <text
          {...text}
          x="28"
          y="36"
          fontSize="29"
          fontWeight="600"
          className="fill-art-coal font-display"
        >
          {number}
        </text>
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 160 120"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      className={cn("bg-das", className)}
    >
      <rect width="160" height="120" fill="var(--das)" />
      <path d="M0 120V64a56 56 0 0 1 56 56Z" fill="var(--der)" />
      <g transform="rotate(-4 80 60)" className="font-display">
        <rect x="50" y="19" width="68" height="88" fill="var(--art-shade)" />
        <rect x="46" y="15" width="68" height="88" fill="var(--art-paper)" />
        <rect x="46" y="15" width="68" height="17" fill="var(--die)" />
        <text {...text} x="80" y="24" fontSize="8.5" fill="var(--art-paper)">
          {part(day, { month: "long" })}
        </text>
        <text {...text} x="80" y="62" fontSize="45" fontWeight="600" fill="var(--art-coal)">
          {number}
        </text>
        <text {...text} x="80" y="92" fontSize="8.5" fill="var(--art-coal)">
          {part(day, { weekday: "long" })}
        </text>
      </g>
    </svg>
  );
}
