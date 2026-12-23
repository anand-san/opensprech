/** One measure over your conversations. One line, one color, the values on demand. */
import { motion } from "motion/react";
import { type PointerEvent, useId, useState } from "react";

import { Card, Text, springs } from "@/design-system";

export interface TrendPoint {
  id: string;
  label: string;
  value: number;
}

const W = 320;
const H = 96;
const PAD = 8;

export function TrendChart({
  title,
  points,
  format,
  better,
}: {
  title: string;
  points: TrendPoint[];
  format: (value: number) => string;
  /** Which way is good. */
  better: "up" | "down";
}) {
  const [at, setAt] = useState<number | null>(null);
  const titleId = useId();
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  const x = (i: number) => PAD + (i / Math.max(1, points.length - 1)) * (W - PAD * 2);
  const y = (value: number) => H - PAD - ((value - low) / span) * (H - PAD * 2);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.value)}`).join("");
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const third = Math.max(1, Math.floor(points.length / 3));
  const before = mean(values.slice(0, third));
  const now = mean(values.slice(-third));
  const improved = better === "up" ? now > before * 1.05 : now < before * 0.95;
  const shown = at === null ? null : points[at];

  function move(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    const i = Math.round(((share * W - PAD) / (W - PAD * 2)) * (points.length - 1));
    setAt(Math.min(points.length - 1, Math.max(0, i)));
  }

  return (
    <Card className="gap-3 p-5" role="figure" aria-labelledby={titleId}>
      <div className="flex flex-col gap-0.5">
        <Text id={titleId} variant="subhead" tone="secondary">
          {title}
        </Text>
        <div className="flex flex-col">
          <Text as="p" variant="title-1" numeric>
            {format(shown ? shown.value : now)}
          </Text>
          <Text variant="caption" truncate>
            {shown ? shown.label : improved ? `from ${format(before)} when you started` : "lately"}
          </Text>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        aria-hidden
        className="h-24 w-full touch-pan-y"
        preserveAspectRatio="none"
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
      >
        <line
          x1="0"
          x2={W}
          y1={H - 1}
          y2={H - 1}
          className="stroke-separator"
          vectorEffect="non-scaling-stroke"
        />
        {at !== null && (
          <line
            x1={x(at)}
            x2={x(at)}
            y1="0"
            y2={H}
            className="stroke-ink-tertiary"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <motion.path
          d={path}
          fill="none"
          className="stroke-accent"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={springs.default}
        />
        {/* A zero-length line with a round cap stays a circle when the chart stretches */}
        <path
          d={`M${x(at ?? points.length - 1)} ${y(values[at ?? values.length - 1]!)}h0.001`}
          className="stroke-accent"
          strokeWidth="9"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {points.map((p) => (
            <tr key={p.id}>
              <th scope="row">{p.label}</th>
              <td>{format(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
