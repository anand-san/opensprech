import type { ComponentProps } from "react";

/**
 * "Moin", set in the three gender shapes: triangles for the M, a circle for
 * the o, a square on a bar for the i, an arch for the n.
 */
export function Wordmark(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 196 64" role="img" aria-label="Moin" {...props}>
      <path d="M0 64V6l29 34L58 6v58H44V41L29 58 14 41v23Z" className="fill-ink" />
      <circle cx="90" cy="42" r="22" className="fill-der" />
      <rect x="121" y="0" width="14" height="14" className="fill-die" />
      <rect x="121" y="20" width="14" height="44" className="fill-ink" />
      <path d="M144 64V42a22 22 0 0 1 44 0v22Z" className="fill-das" />
      <path d="M159 64V44a7 7 0 0 1 14 0v20Z" className="fill-canvas" />
    </svg>
  );
}

/** The mark on its own: the three shapes, saying hello. */
export function Mark(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden {...props}>
      <circle cx="14" cy="15" r="12" className="fill-der" />
      <rect x="26" y="3" width="20" height="24" className="fill-die" />
      <path d="M24 22 44 46H4Z" className="fill-das" />
    </svg>
  );
}
