/** The frame for anything you do one after another: a drill, your cards, the level check. */
import { X } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useEffect, useRef } from "react";
import { useNavigate } from "react-router";

import { Button, cn, springs } from "@/design-system";

export function Session({
  value,
  total,
  exit,
  aside,
  children,
}: {
  value: number;
  total: number;
  /** Where the X goes. */
  exit: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="mx-auto flex w-full max-w-2xl items-center gap-4 px-4 py-4">
        <Button
          variant="plain"
          tone="neutral"
          icon
          aria-label="Stop"
          onClick={() => void navigate(exit)}
        >
          <X />
        </Button>
        <div
          role="progressbar"
          aria-label="Progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={value}
          className="h-2 flex-1 bg-fill-strong"
        >
          <motion.div
            className="h-full bg-ink"
            initial={false}
            animate={{ width: `${total ? (value / total) * 100 : 0}%` }}
            transition={springs.default}
          />
        </div>
        {aside}
      </header>
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pb-8 pt-4 md:pt-12">
        {children}
      </main>
    </div>
  );
}

/** Calls the handler for a key, unless somebody is typing something it would take away. */
export function useKeys(handlers: Record<string, (() => void) | undefined>) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement;
      const typing = target.matches("input, textarea, [contenteditable]");
      if (typing && event.key !== "Enter") return;
      // Enter and space on a focused button already press it
      if (
        (event.key === "Enter" || event.key === " ") &&
        target.closest("button, a, [role=dialog]")
      )
        return;
      const handler = ref.current[event.key];
      if (!handler) return;
      event.preventDefault();
      handler();
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
}

/** The key that does the same thing. Hidden where there is no keyboard. */
export function Key({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      aria-hidden
      className={cn(
        "hidden min-w-5 items-center justify-center rounded-xs border border-current/25 px-1 font-sans text-caption opacity-85 pointer-fine:inline-flex",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
