/** In the review of a conversation from the learning plan: how far they are, and how it felt. */
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";

import { Alert, AlertDescription, Button, Card, Text } from "@/design-system";
import type { LearningPlan, PlanChange, Talk } from "@/shared/api.ts";

import { messageOf } from "../lib/api.ts";
import { todayQuery } from "../lib/queries.ts";
import { PutInCalendar } from "./plan-calendar.tsx";
import { stepTitle, useChangePlan } from "./learning-plan.tsx";

type Felt = Extract<PlanChange, { felt: unknown }>["felt"];

const ANSWERS: { felt: Felt; label: string }[] = [
  { felt: "easy", label: "Too easy" },
  { felt: "right", label: "About right" },
  { felt: "hard", label: "Too hard" },
];

/** What changes now. "most": it doesn't get any easier, or harder, than this. */
export function replyTo(felt: Felt, { most }: Pick<LearningPlan, "most">): string {
  if (felt === "right") return "Good. Then it goes on like this.";
  if (felt === "hard") {
    return most
      ? "It doesn't get easier than this, but it gets more familiar. Say the warm-up sentences out loud first."
      : "Good to know. The next ones are easier, and people will be patient.";
  }
  return most
    ? "Good. From now on, people talk the way they do in real life."
    : "Good. The next ones are a level harder.";
}

export function PlanProgress({ talk }: { talk: Talk }) {
  const { data: today } = useQuery(todayQuery);
  const change = useChangePlan();
  const plan = today?.learningPlan;
  const step = plan?.steps.find((s) => s.done && s.talkId === talk.id);
  if (!plan || !step) return null;
  const done = plan.steps.filter((s) => s.done).length;
  const next = plan.steps.find((s) => !s.done);
  const said = change.variables && "felt" in change.variables ? change.variables.felt : undefined;
  return (
    <section aria-label="Your learning plan">
      <Card className="gap-4">
        <Text variant="title-3">
          {done} of {plan.steps.length} in your learning plan done
        </Text>
        {change.data && said ? (
          <Text
            ref={(reply) => reply?.focus()}
            tabIndex={-1}
            role="status"
            className="outline-none"
          >
            {replyTo(said, change.data)}
          </Text>
        ) : (
          plan.askHow &&
          step.kind !== "exam" && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <Text id="how-was-it">How was it for you?</Text>
              <div role="group" aria-labelledby="how-was-it" className="flex flex-wrap gap-2">
                {ANSWERS.map(({ felt, label }) => (
                  <Button
                    key={felt}
                    size="sm"
                    variant="tinted"
                    tone="neutral"
                    loading={change.isPending && said === felt}
                    disabled={change.isPending}
                    onClick={() => change.mutate({ felt })}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>
          )
        )}
        {change.error && (
          <Alert tone="danger">
            <AlertDescription>{messageOf(change.error)}</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-separator pt-4">
          <div className="flex flex-col gap-1">
            <Text variant="subhead">
              {!next ? (
                "The next three start from what went wrong here."
              ) : next.kind === "own" ? (
                "Next: your own conversation, any day you like."
              ) : next.title === null ? (
                <>Next: a conversation around your words, any day you like.</>
              ) : (
                <>
                  Next: <span lang="de">„{stepTitle(next)}“</span>, any day you like.
                </>
              )}
            </Text>
            {next && <PutInCalendar today={today} step={next} />}
          </div>
          <Button variant="link" asChild>
            <Link to="/app">See your learning plan</Link>
          </Button>
        </div>
      </Card>
    </section>
  );
}
