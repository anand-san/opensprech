/**
 * What you did, as a poster. Every day is a tile, and every kind of practice
 * leaves its own shape on it: a conversation the big curve, words the stripes,
 * a drill the triangle, an exam task the ring, a letter the small square.
 */
import type { ReactNode } from "react";

import { cn } from "@/design-system";
import type { ActivityDay, ActivityKind } from "@/shared/api.ts";
import { seeded, shuffle } from "@/shared/random.ts";

const PAPER = "var(--art-paper)";
const GROUNDS = ["var(--der)", "var(--die)", "var(--das)", "var(--art-coal)"];

export const KIND_NAMES: Record<ActivityKind, { one: string; many: string }> = {
  talk: { one: "conversation", many: "conversations" },
  cards: { one: "card", many: "cards" },
  drill: { one: "drill", many: "drills" },
  exam: { one: "exam task", many: "exam tasks" },
  letter: { one: "letter", many: "letters" },
};

export function describeDay(day: ActivityDay): string {
  const parts = (Object.keys(KIND_NAMES) as ActivityKind[]).flatMap((kind) => {
    const n = day.counts[kind] ?? 0;
    return n ? [`${n} ${n === 1 ? KIND_NAMES[kind].one : KIND_NAMES[kind].many}`] : [];
  });
  return parts.length ? parts.join(", ") : "a day off";
}

/** A 40 by 40 tile. Draws only shapes, so it can sit in any SVG. */
export function DayTile({ day, future = false }: { day: ActivityDay; future?: boolean }) {
  const { counts } = day;
  const active = Object.values(counts).some(Boolean);
  if (!active) {
    return <circle cx="20" cy="20" r={future ? 1 : 2} fill="var(--art-stone)" />;
  }
  const random = seeded(day.day);
  const [ground, first, second, third] = shuffle([...GROUNDS, PAPER], random) as [
    string,
    string,
    string,
    string,
  ];
  const turn = Math.floor(random() * 4) * 90;
  const layers: ReactNode[] = [];
  if (counts.cards) {
    layers.push(
      <g key="cards" fill={third}>
        {[4, 14, 24, 34].map((x) => (
          <rect key={x} x={x} y="0" width="4" height="40" />
        ))}
      </g>,
    );
  }
  if (counts.talk) layers.push(<path key="talk" d="M0 0h34A34 34 0 0 1 0 34Z" fill={first} />);
  if (counts.drill) layers.push(<path key="drill" d="M40 14v26H14Z" fill={second} />);
  if (counts.exam) {
    layers.push(
      <circle key="exam" cx="20" cy="20" r="10" fill="none" stroke={PAPER} strokeWidth="4" />,
    );
  }
  if (counts.letter) {
    layers.push(<rect key="letter" x="26" y="4" width="10" height="10" fill={third} />);
  }
  return (
    <>
      <rect width="40" height="40" fill={ground} />
      <g transform={`rotate(${turn} 20 20)`}>{layers}</g>
    </>
  );
}

/** One day on its own, for the week strip. */
export function DayStamp({ day, className }: { day: ActivityDay; className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      role="img"
      aria-label={describeDay(day)}
      className={cn("block bg-fill", className)}
    >
      <DayTile day={day} />
    </svg>
  );
}

const COLUMNS = 7;

/** A month, Monday to Sunday. `days` has every day of it, oldest first. */
export function MonthPoster({
  days,
  offset,
  today,
  className,
  id,
}: {
  days: ActivityDay[];
  /** Which weekday the month starts on, 0 for Monday. */
  offset: number;
  today: string;
  className?: string;
  id?: string;
}) {
  const rows = Math.ceil((offset + days.length) / COLUMNS);
  return (
    <svg
      id={id}
      viewBox={`0 0 ${COLUMNS * 40} ${rows * 40}`}
      role="img"
      aria-label={`Your month as a poster: ${days.filter((d) => Object.values(d.counts).some(Boolean)).length} days with German in them.`}
      className={cn("block", className)}
    >
      {days.map((day, i) => {
        const at = i + offset;
        return (
          <g
            key={day.day}
            transform={`translate(${(at % COLUMNS) * 40} ${Math.floor(at / COLUMNS) * 40})`}
          >
            <DayTile day={day} future={day.day > today} />
          </g>
        );
      })}
    </svg>
  );
}

/** Saves the poster as a picture, with its title set below it. */
export async function downloadPoster(
  svg: SVGSVGElement,
  title: string,
  line: string,
): Promise<void> {
  const styles = getComputedStyle(document.documentElement);
  const color = (name: string) => styles.getPropertyValue(name).trim();
  const { width, height } = svg.viewBox.baseVal;
  const source = new XMLSerializer()
    .serializeToString(svg)
    .replace(/var\((--[\w-]+)\)/g, (_, name: string) => color(name))
    .replace(/<svg /, `<svg width="${width * 5}" height="${height * 5}" `);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  await image.decode();
  await document.fonts.load("700 96px 'Jost Variable'");

  const margin = 120;
  const canvas = document.createElement("canvas");
  canvas.width = width * 5 + margin * 2;
  canvas.height = height * 5 + margin * 2 + 300;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = color("--art-paper");
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, margin, margin);
  pen.fillStyle = color("--art-coal");
  pen.font = "700 110px 'Jost Variable'";
  pen.fillText(title, margin - 6, canvas.height - margin - 90);
  pen.font = "500 44px 'Jost Variable'";
  pen.fillText(line, margin, canvas.height - margin - 14);
  pen.textAlign = "right";
  pen.fillText("OpenSprech", canvas.width - margin, canvas.height - margin - 14);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (blob) save(blob, `opensprech-${title.toLowerCase().replace(/\s+/g, "-")}.png`);
}

export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
