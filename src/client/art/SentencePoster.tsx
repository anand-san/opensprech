/**
 * A sentence somebody got wrong and has now said from memory: big, on its own
 * sheet, with the shape of every noun in it. Only their conversation could make it.
 */
import { motion } from "motion/react";

import { cn, springs, Text } from "@/design-system";
import { gendersIn } from "@/shared/german/genders-in.ts";

import { GenderShape } from "./gender.tsx";

/** Letters. More than that in the biggest type fills a whole phone. */
const LONG = 32;

export function SentencePoster({ text, className }: { text: string; className?: string }) {
  const genders = gendersIn(text);
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={springs.default}
      className={cn(
        "flex flex-col gap-6 rounded-card bg-art-coal p-6 text-art-paper md:p-8",
        className,
      )}
    >
      {genders.length > 0 && (
        <span className="flex gap-3 text-[4rem] md:text-[5rem]" aria-hidden>
          {genders.map((gender, i) => (
            <motion.span
              // The same gender can come twice
              key={i}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ ...springs.momentum, delay: 0.15 + i * 0.12 }}
              className="flex"
            >
              <GenderShape gender={gender} />
            </motion.span>
          ))}
        </span>
      )}
      <Text
        as="p"
        lang="de"
        variant={text.length > LONG ? "title-1" : "display"}
        className="text-pretty text-art-paper"
      >
        {text}
      </Text>
    </motion.div>
  );
}
