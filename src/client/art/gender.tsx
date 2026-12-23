import type { ComponentProps } from "react";

import { cn } from "@/design-system";
import type { Gender } from "@/shared/german/decline.ts";
import { genderOf } from "@/shared/german/text.ts";

const ARTICLES: Record<Gender, string> = { m: "der", f: "die", n: "das" };
export const GENDER_FILL: Record<Gender, string> = {
  m: "fill-der",
  f: "fill-die",
  n: "fill-das",
};
export const GENDER_INK: Record<Gender, string> = {
  m: "text-der-ink",
  f: "text-die-ink",
  n: "text-das-ink",
};

/** der is a circle, die is a square, das is a triangle. Everywhere. */
export function GenderShape({
  gender,
  className,
  ...props
}: { gender: Gender } & ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={cn("size-[0.62em] shrink-0", GENDER_FILL[gender], className)}
      {...props}
    >
      {gender === "m" && <circle cx="12" cy="12" r="12" />}
      {gender === "f" && <rect x="1" y="1" width="22" height="22" />}
      {gender === "n" && <path d="M12 0.8 24 23H0Z" />}
    </svg>
  );
}

/** A German entry. Nouns get their shape, and the article its color. */
export function German({
  text,
  className,
  shape = true,
}: {
  text: string;
  className?: string;
  shape?: boolean;
}) {
  const gender = genderOf(text);
  if (!gender) {
    return (
      <span lang="de" className={className}>
        {text}
      </span>
    );
  }
  const article = ARTICLES[gender];
  return (
    <span lang="de" className={cn("inline-flex items-baseline gap-[0.35em]", className)}>
      {shape && <GenderShape gender={gender} />}
      <span>
        <span className={GENDER_INK[gender]}>{article}</span>
        {text.slice(article.length)}
      </span>
    </span>
  );
}
