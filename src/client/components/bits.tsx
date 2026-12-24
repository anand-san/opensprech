/** Small pieces several screens share. */
import { useQuery } from "@tanstack/react-query";
import { CircleAlert, RotateCw } from "lucide-react";
import type { ReactNode } from "react";

import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Skeleton,
  Text,
  type TextProps,
  cn,
} from "@/design-system";
import type { Allowance, SceneMode } from "@/shared/api.ts";

import { messageOf } from "../lib/api.ts";
import { profileQuery, queryClient } from "../lib/queries.ts";

/** So that a screen reader picks the right voice. */
function useOwnLanguage() {
  const { data } = useQuery({ ...profileQuery, enabled: false }, queryClient);
  return data?.language;
}

/** Text in the learner's own language: Arabic and Persian run right to left. */
export function Explained({ children, ...props }: TextProps & { children: ReactNode }) {
  return (
    <Text dir="auto" lang={useOwnLanguage()} {...props}>
      {typeof children === "string" ? <Mixed text={children} /> : children}
    </Text>
  );
}

/** German inside Arabic or Persian keeps its direction, or "-en" turns into "en-". */
export function Mixed({ text }: { text: string }) {
  if (!/\p{Script=Arabic}/u.test(text)) return text;
  return text.split(/(-?\p{Script=Latin}+(?:[\s'’,-]+\p{Script=Latin}+)*-?)/u).map((part, i) =>
    i % 2 ? (
      <bdi key={i} dir="ltr">
        {part}
      </bdi>
    ) : (
      part
    ),
  );
}

/** `**bold**` in our own content. */
export function Rich({ text }: { text: string }) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
    part.startsWith("**") ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

export function LoadError({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <Alert tone="danger">
      <CircleAlert />
      <AlertDescription className="flex flex-wrap items-center gap-3">
        {messageOf(error)}
        {retry && (
          <Button size="sm" variant="tinted" tone="neutral" onClick={retry}>
            <RotateCw />
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-56 w-full rounded-card" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-36 rounded-card" />
        <Skeleton className="h-36 rounded-card" />
      </div>
    </div>
  );
}

export const CHECK_FAILED =
  "We couldn't check your German this time. Here's how the conversation went.";

export const MODE_NAMES: Record<SceneMode, string> = {
  "in-person": "Face to face",
  "incoming-call": "They call you",
  "outgoing-call": "You call them",
};

export function LevelBadge({ level }: { level: string }) {
  return <Badge tone="neutral">{level}</Badge>;
}

/** What's left, said once it matters. */
export function AllowanceNote({
  allowance,
  one,
  many,
  className,
}: {
  allowance: Allowance;
  one: string;
  many: string;
  className?: string;
}) {
  const left = Math.max(0, allowance.limit - allowance.used);
  // Plus is "as much as you like": counting down from 20 would only worry people
  if (allowance.per === "day" && left > 3) return null;
  const span = {
    day: "today",
    week: "this week",
    month: "this month",
    guest: "without an account",
  }[allowance.per];
  return (
    <Text variant="caption" className={cn(className)}>
      {left === 0 ? `No ${many} left ${span}` : `${left} ${left === 1 ? one : many} left ${span}`}
    </Text>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <Text variant="title-2">{children}</Text>
      {aside}
    </div>
  );
}
