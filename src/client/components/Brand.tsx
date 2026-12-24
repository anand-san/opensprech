import { Link } from "react-router";

import { cn, focusRing } from "@/design-system";

import { Mark, Wordmark } from "../art/Wordmark.tsx";

/** The wordmark, linking home. short: only the mark where a full header leaves no room for the name. */
export function Brand({ to = "/", short = false }: { to?: string; short?: boolean }) {
  return (
    <Link to={to} className={cn("flex shrink-0 items-center rounded-xs", focusRing)}>
      {short && (
        <>
          <Mark className="h-8 lg:hidden" />
          <span className="sr-only lg:hidden">OpenSprech</span>
        </>
      )}
      <Wordmark className={cn("h-8", short && "hidden lg:block")} />
    </Link>
  );
}
