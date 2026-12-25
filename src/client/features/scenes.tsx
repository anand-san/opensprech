/** Choosing a scene and starting it: used by Today, Speak and the review. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { MapPin, Phone, UserRound } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { Link, useNavigate } from "react-router";

import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Text,
  cn,
  focusRing,
  pressable,
} from "@/design-system";
import type { Pace, SceneCard, StartTalkInput } from "@/shared/api.ts";

import { ScenePoster } from "../art/ScenePoster.tsx";
import { LevelBadge, MODE_NAMES } from "../components/bits.tsx";
import { ApiRequestError, api, isLimit, messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import { practised, queryClient, talkQuery, todayQuery } from "../lib/queries.ts";
import { settings } from "../lib/settings.ts";
import { enter, sessionNow } from "./guest.ts";

/** Starts a conversation and goes there. `blind`: without saying who or what about. */
/** While a conversation is starting. */
export const START_TALK = ["start-talk"];

export function useStartTalk({ blind = false }: { blind?: boolean } = {}) {
  const navigate = useNavigate();
  const known = authClient.useSession();
  return useMutation({
    mutationKey: START_TALK,
    mutationFn: async (input: StartTalkInput) => {
      // From the front page, before anybody has signed in
      if (!(await sessionNow(known))) await enter();
      const { partner } = settings.get();
      return api.startTalk(input.kind === "scene" && partner ? { ...input, partner } : input);
    },
    onSuccess: (talk) => {
      queryClient.setQueryData(talkQuery(talk.id).queryKey, talk);
      practised();
      void navigate(`/talk/${talk.id}${blind ? "?blind" : ""}`);
    },
  });
}

/** A conversation written around the words on the learner's cards. */
export function UseWords({ children, ...props }: ComponentProps<typeof Button>) {
  const start = useStartTalk();
  const { data } = useQuery(todayQuery);
  return (
    <>
      <Button
        {...props}
        loading={start.isPending}
        onClick={() => start.mutate({ kind: "words", pace: data?.profile.pace ?? "patient" })}
      >
        {children}
      </Button>
      <StartError error={start.error} />
    </>
  );
}

/** Why a conversation didn't start, with the way out when it's the plan. */
export function StartError({ error }: { error: Error | null }) {
  if (!error) return null;
  const limit = isLimit(error);
  return (
    <Alert tone={limit ? "accent" : "danger"}>
      <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="flex-1">{messageOf(error)}</span>
        {limit && (
          <PlanLink guest={error instanceof ApiRequestError && error.code === "guest_limit"} />
        )}
      </AlertDescription>
    </Alert>
  );
}

export function PlanLink({ guest = false }: { guest?: boolean }) {
  const { data } = useQuery(todayQuery);
  return (
    <Button size="sm" asChild>
      {guest || data?.guest ? (
        <Link to="/sign-in">Create a free account</Link>
      ) : (
        <Link to="/app/billing">See Plus</Link>
      )}
    </Button>
  );
}

export function PaceChoice({ value, onChange }: { value: Pace; onChange: (pace: Pace) => void }) {
  const options: { id: Pace; name: string; text: string }[] = [
    {
      id: "patient",
      name: "Patient",
      text: "Short sentences, common words, all the time you need.",
    },
    { id: "real", name: "Real", text: "The way people talk, slang and impatience included." },
  ];
  return (
    <div role="radiogroup" aria-label="How they speak" className="grid grid-cols-2 gap-2">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "flex flex-col gap-0.5 rounded-control border p-3 text-left",
            value === option.id ? "border-accent bg-accent-soft" : "border-separator hover:bg-fill",
            focusRing,
            pressable,
          )}
        >
          <Text as="span" variant="headline">
            {option.name}
          </Text>
          <Text as="span" variant="caption">
            {option.text}
          </Text>
        </button>
      ))}
    </div>
  );
}

export function SceneFacts({
  scene,
}: {
  scene: Pick<SceneCard, "level" | "mode"> & { place?: string };
}) {
  return (
    <Text
      as="div"
      variant="subhead"
      tone="secondary"
      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 [&_svg]:size-3.5"
    >
      <LevelBadge level={scene.level} />
      <span className="flex items-center gap-1">
        {scene.mode === "in-person" ? <UserRound aria-hidden /> : <Phone aria-hidden />}
        {MODE_NAMES[scene.mode]}
      </span>
      {scene.mode === "in-person" && scene.place && (
        <span lang="de" className="flex items-center gap-1">
          <MapPin aria-hidden />
          {scene.place}
        </span>
      )}
    </Text>
  );
}

/** The same as StartError, for a page full of scenes: the reason has to come to where you are. */
export function StartProblem({ error, onClose }: { error: Error | null; onClose: () => void }) {
  // Keeps the text on screen while the dialog closes
  const [shown, setShown] = useState(error);
  if (error && error !== shown) setShown(error);
  const limit = isLimit(shown);
  return (
    <Dialog open={error !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{limit ? "That's all for now" : "That didn't start"}</DialogTitle>
          <DialogDescription>{shown && messageOf(shown)}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {limit ? <WaysOn /> : <Button onClick={onClose}>All right</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** No conversations left: what still works, and how to get more. */
export function WaysOn() {
  const { data: today } = useQuery(todayQuery);
  if (today?.guest) {
    return (
      <Button size="lg" asChild>
        <Link to="/sign-in">Create a free account</Link>
      </Button>
    );
  }
  return (
    <>
      <Button size="lg" asChild>
        <Link to={today ? `/app/train/${today.drill.topic}` : "/app/train"}>Do a drill</Link>
      </Button>
      <Button size="lg" variant="plain" tone="neutral" asChild>
        <Link to="/app/billing">See Plus</Link>
      </Button>
    </>
  );
}

/** A scene as a poster you can press. */
export function SceneTile({
  scene,
  starting,
  disabled,
  onOpen,
}: {
  scene: SceneCard;
  starting: boolean;
  disabled: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      aria-busy={starting}
      className={cn(
        "group flex flex-col gap-2.5 rounded-card text-left",
        starting && "animate-pulse",
        focusRing,
        pressable,
      )}
    >
      <span className="relative block w-full overflow-hidden rounded-card">
        <ScenePoster
          motif={scene.motif}
          seed={scene.id}
          className="aspect-4/3 w-full transition-transform duration-500 ease-spring group-hover:scale-105"
        />
        {scene.mode !== "in-person" && (
          <span className="absolute bottom-2 right-2 flex size-7 items-center justify-center rounded-full bg-surface text-ink">
            <Phone aria-hidden className="size-3.5" />
          </span>
        )}
      </span>
      <span className="flex flex-col gap-1">
        <Text as="span" variant="headline" lang="de">
          {scene.title}
        </Text>
        <Text as="span" variant="subhead" tone="secondary" className="line-clamp-3 text-pretty">
          {scene.summary}
        </Text>
        <Text as="span" variant="caption">
          {scene.level}
          {scene.mode !== "in-person" && `, ${MODE_NAMES[scene.mode].toLowerCase()}`}
          {scene.played > 0 && `, played ${scene.played === 1 ? "once" : `${scene.played} times`}`}
        </Text>
      </span>
    </button>
  );
}
