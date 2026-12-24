/** From a public page into a conversation: the button, and what it costs (nothing). */
import { ArrowRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";

import { Alert, AlertDescription, Button, Text } from "@/design-system";
import { EXAM_DOOR } from "@/shared/content/doorstep.ts";
import type { Guide } from "@/shared/content/guides.ts";

import { messageOf } from "../lib/api.ts";
import { authClient } from "../lib/auth.ts";
import type { useGuestTalk } from "./guest.ts";

/** The way into the conversation: on top, for whoever came to practise, and again below the sentences. */
export function PracticeStart({
  practice,
  start,
  announce = false,
  children,
}: {
  practice: Pick<Guide["practice"], "start" | "action">;
  start: ReturnType<typeof useGuestTalk>;
  /** Both show why it didn't start. Screen readers should hear it once. */
  announce?: boolean;
  children?: ReactNode;
}) {
  const { data: session } = authClient.useSession();
  const exams = "exams" in practice.start ? practice.start.exams : [];
  const [exam, ...others] = exams;
  const limit = exam ? start.examLimit : start.limit;
  const begin = (id = exam?.id) => {
    if (id) start.mutate({ exam: EXAM_DOOR[id] });
    else if ("sceneId" in practice.start) start.mutate({ sceneId: practice.start.sceneId });
  };
  return (
    <div className="flex flex-col items-start gap-3 print:hidden">
      {limit ? (
        <Text role={announce ? "status" : undefined}>{limit}</Text>
      ) : (
        start.error && (
          <Alert tone="danger" role={announce ? "alert" : "none"}>
            <AlertDescription>{messageOf(start.error)}</AlertDescription>
          </Alert>
        )
      )}
      <div className="flex flex-wrap items-center gap-2">
        {limit ? (
          <Button size="lg" asChild>
            <Link to="/sign-in">Sign in for free</Link>
          </Button>
        ) : (
          <Button size="lg" loading={start.isPending} onClick={() => begin()}>
            {practice.action}
            <ArrowRight />
          </Button>
        )}
        {children}
      </div>
      {!limit && !session && <Text variant="subhead">Five minutes, free, no account.</Text>}
      {!limit && exam && (
        <Text variant="subhead" as="p">
          The task is in the format of {exam.name}. Start one for{" "}
          {others.map(({ id, name }, i) => (
            <Fragment key={id}>
              {i > 0 && " or "}
              <Button variant="link" disabled={start.isPending} onClick={() => begin(id)}>
                {name}
              </Button>
            </Fragment>
          ))}
          .
        </Text>
      )}
    </div>
  );
}
