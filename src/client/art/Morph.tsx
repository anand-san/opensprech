/**
 * The correction, as movement: words that were in the wrong place travel to
 * the right one, wrong forms turn into right ones, extra words fall away.
 */
import { AnimatePresence, motion } from "motion/react";
import { useMemo } from "react";

import { cn, springs } from "@/design-system";
import { type MorphToken, morph } from "@/shared/german/morph.ts";

const BEFORE: Record<MorphToken["state"], string> = {
  same: "",
  moved: "text-die-ink underline decoration-wavy decoration-from-font underline-offset-4",
  changed: "text-die-ink underline decoration-wavy decoration-from-font underline-offset-4",
  removed: "text-die-ink line-through",
  added: "",
};
const AFTER: Record<MorphToken["state"], string> = {
  same: "",
  moved: "text-accent font-semibold",
  changed: "text-accent font-semibold",
  removed: "",
  added: "text-accent font-semibold",
};

export function Morph({
  wrong,
  right,
  corrected,
  className,
}: {
  wrong: string;
  right: string;
  /** false shows what was said, true what it should be. */
  corrected: boolean;
  className?: string;
}) {
  const { from, to } = useMemo(() => morph(wrong, right), [wrong, right]);
  const tokens = corrected ? to : from;
  return (
    <span lang="de" className={cn("flex flex-wrap items-baseline gap-x-[0.28em]", className)}>
      <span className="sr-only">{corrected ? right : wrong}</span>
      <AnimatePresence mode="popLayout" initial={false}>
        {tokens.map((token) => (
          <motion.span
            key={token.id}
            layout="position"
            aria-hidden
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={springs.momentum}
            className="relative inline-block"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={token.text}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={springs.default}
                className={cn("inline-block", (corrected ? AFTER : BEFORE)[token.state])}
              >
                {token.text}
              </motion.span>
            </AnimatePresence>
          </motion.span>
        ))}
      </AnimatePresence>
    </span>
  );
}
