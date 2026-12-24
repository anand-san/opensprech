/** What the articles are made of. The demos are the app's own pieces, with examples in them. */
import { RotateCcw } from "lucide-react";
import { useInView } from "motion/react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link } from "react-router";

import { Button, Card, cn, Text } from "@/design-system";
import { type GuideSlug, guidePath } from "@/shared/content/guide-links.ts";

import { Morph } from "../art/Morph.tsx";
import { SayButton } from "../components/SayButton.tsx";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <Text variant="title-2" as="h2">
        {title}
      </Text>
      {children}
    </section>
  );
}

export function De({ children }: { children: ReactNode }) {
  return <span lang="de">{children}</span>;
}

/** To a page somebody else wrote. */
export function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Button variant="link" asChild>
      <a href={href}>{children}</a>
    </Button>
  );
}

export function ToGuide({ slug, children }: { slug: GuideSlug; children: ReactNode }) {
  return (
    <Button variant="link" asChild>
      <Link to={guidePath(slug)}>{children}</Link>
    </Button>
  );
}

export function Points({ children, ordered }: { children: ReactNode; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return (
    <List
      className={cn(
        "flex flex-col gap-2 pl-5 marker:text-ink-secondary",
        ordered ? "list-decimal" : "list-disc",
      )}
    >
      {children}
    </List>
  );
}

export function Point({ children }: { children: ReactNode }) {
  return (
    <Text as="li" className="pl-1">
      {children}
    </Text>
  );
}

/** German to say, with its meaning. */
export function Lines({ lines }: { lines: { de: string; en: string }[] }) {
  return (
    <ul className="flex flex-col divide-y divide-separator border-y border-separator">
      {lines.map(({ de, en }) => (
        <li key={de} className="flex items-start gap-3 py-3.5">
          <div className="flex flex-1 flex-col gap-0.5">
            <Text as="p" variant="title-3" lang="de">
              {de}
            </Text>
            <Text variant="subhead" tone="secondary">
              {en}
            </Text>
          </div>
          <span className="print:hidden">
            <SayButton text={de} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A sentence that puts itself right, as in a review. */
export function Fix({ wrong, right, why }: { wrong: string; right: string; why: string }) {
  const frame = useRef<HTMLElement>(null);
  const seen = useInView(frame, { once: true, amount: 0.7 });
  const [corrected, setCorrected] = useState(false);
  useEffect(() => {
    if (!seen || corrected) return;
    const timer = setTimeout(() => setCorrected(true), 1100);
    return () => clearTimeout(timer);
  }, [seen, corrected]);
  return (
    <Card asChild className="gap-3 md:p-6">
      <figure ref={frame}>
        <figcaption>
          <Text as="span" variant="caption">
            Example
          </Text>
          <span className="sr-only">
            . Said: <span lang="de">{wrong}</span>. Right: <span lang="de">{right}</span>.
          </span>
        </figcaption>
        <Text as="div" variant="title-1" className="font-medium" aria-hidden>
          <Morph wrong={wrong} right={right} corrected={corrected} />
        </Text>
        <Text tone="secondary">{why}</Text>
        <div className="-ml-2 flex items-center gap-1 print:hidden">
          <SayButton text={right} />
          <Button size="sm" variant="plain" tone="neutral" onClick={() => setCorrected(false)}>
            <RotateCcw />
            Watch it again
          </Button>
        </div>
      </figure>
    </Card>
  );
}

/** A picture of the app, taken by scripts/article-pictures.mjs. */
export function Shot({ name, alt, caption }: { name: string; alt: string; caption: string }) {
  return (
    <figure className="mx-auto flex w-full max-w-64 flex-col gap-2">
      {(["light", "dark"] as const).map((theme) => (
        <img
          key={theme}
          src={`/blog/${name}-${theme}.webp`}
          alt={alt}
          width={780}
          height={1688}
          loading="lazy"
          decoding="async"
          className={cn(
            "h-auto w-full rounded-sheet border border-separator",
            theme === "light" ? "dark:hidden" : "hidden dark:block",
          )}
        />
      ))}
      <Text as="figcaption" variant="caption">
        {caption}
      </Text>
    </figure>
  );
}
