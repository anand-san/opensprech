import { Link } from "react-router";

import { cn, focusRing } from "@/design-system";

import { Wordmark } from "../art/Wordmark.tsx";

/** The wordmark, linking home. */
export function Brand({ to = "/", className }: { to?: string; className?: string }) {
  return (
    <Link to={to} className={cn("flex shrink-0 items-center rounded-xs", focusRing, className)}>
      <Wordmark className="h-8" />
    </Link>
  );
}
