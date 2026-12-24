/** Scores, shown as what they are: an estimate with a range. */
import { motion } from "motion/react";

import { Text, cn, springs } from "@/design-system";

/** 0 to 100 with the pass mark drawn in. The bar is a range, because the estimate is one. */
export function RangeBar({
  low,
  high,
  pass,
  className,
}: {
  low: number;
  high: number;
  pass: number;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`Between ${low} and ${high} percent. You need ${pass}.`}
      className={cn("relative mb-6 h-4 w-full bg-fill", className)}
    >
      <motion.div
        className={cn(
          "absolute inset-y-0",
          low >= pass ? "bg-success" : high < pass ? "bg-die" : "bg-das",
        )}
        initial={{ left: "0%", width: "0%" }}
        animate={{ left: `${low}%`, width: `${Math.max(3, high - low)}%` }}
        transition={{ ...springs.default, visualDuration: 0.8 }}
      />
      <span
        aria-hidden
        className="absolute -inset-y-1.5 w-0.5 bg-ink"
        style={{ left: `${pass}%` }}
      />
      <Text
        as="span"
        variant="caption"
        aria-hidden
        className="absolute top-full mt-1.5 -translate-x-1/2 whitespace-nowrap"
        style={{ left: `${pass}%` }}
      >
        {pass}% to pass
      </Text>
    </div>
  );
}
