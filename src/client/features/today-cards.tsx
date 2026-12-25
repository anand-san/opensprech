/** The two kinds of cards on Today: the one that leads, and the small ones below it. */
import { ArrowRight, Check } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

import { Card, Text, cn, focusRing, textVariants } from "@/design-system";

/** The big card: a picture, what it is, and the one main button of the page. */
export function Lead({
  label,
  name,
  picture,
  children,
}: {
  label: ReactNode;
  name: string;
  picture: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={name}>
      <Card className="gap-0 overflow-hidden p-0 md:grid md:grid-cols-[1.1fr_1fr]">
        <div className="min-h-52 md:min-h-80">{picture}</div>
        <div className="flex flex-col gap-4 p-6 md:p-8">
          <Text as="p" variant="subhead" tone="secondary" className="font-medium">
            {label}
          </Text>
          {children}
        </div>
      </Card>
    </section>
  );
}

function Step({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <Text
      as="span"
      variant="subhead"
      tone="secondary"
      className="flex items-center gap-1.5 font-medium"
    >
      {done && <Check aria-label="Done today" className="size-4 text-success" />}
      {children}
    </Text>
  );
}

/** A big plain number or shape, a line, and the whole card is the button. */
export function StepCard({
  to,
  onClick,
  busy = false,
  done,
  label,
  title,
  text,
  art,
}: {
  /** Where it leads, or what it does. */
  to?: string;
  onClick?: () => void;
  busy?: boolean;
  done: boolean;
  label: string;
  title: ReactNode;
  text: ReactNode;
  art: ReactNode;
}) {
  const inside = (
    <>
      {art}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <Step done={done}>{label}</Step>
        <span className={textVariants({ variant: "title-3" })}>{title}</span>
        <Text as="span" variant="subhead" tone="secondary">
          {text}
        </Text>
      </span>
      <ArrowRight aria-hidden className="size-5 shrink-0 text-ink-secondary" />
    </>
  );
  const look = cn("flex-row items-center gap-5 text-left", busy && "animate-pulse", focusRing);
  return (
    <Card interactive asChild className="gap-0">
      {to ? (
        <Link to={to} className={look}>
          {inside}
        </Link>
      ) : (
        <button type="button" disabled={busy} aria-busy={busy} onClick={onClick} className={look}>
          {inside}
        </button>
      )}
    </Card>
  );
}
