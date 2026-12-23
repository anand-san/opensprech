import { useQuery } from "@tanstack/react-query";
import { Lightbulb } from "lucide-react";
import { Link, Navigate, useParams } from "react-router";

import { Button, Text } from "@/design-system";
import { type Block, TOPIC_BY_ID, type TopicId } from "@/shared/content/topics.ts";

import { LevelBadge, Rich } from "../components/bits.tsx";
import { SayButton } from "../components/SayButton.tsx";
import { cardsQuery } from "../lib/queries.ts";

/** The rule on one page, then ten sentences to feel it. */
export function TopicPage() {
  const { topic: id = "" } = useParams();
  const topic = TOPIC_BY_ID.get(id as TopicId);
  if (!topic) return <Navigate to="/app/train" replace />;
  return (
    <article className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <header className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <LevelBadge level={topic.level} />
          <Text as="span" variant="subhead" tone="secondary" lang="de">
            {topic.de}
          </Text>
        </div>
        <Text variant="display">{topic.title}</Text>
        <Text variant="title-2" as="p" className="font-medium text-ink-secondary">
          {topic.rule}
        </Text>
        <Button size="lg" asChild className="self-start">
          <Link to={`/train/${topic.id}`}>Ten sentences</Link>
        </Button>
      </header>
      <Mine topic={topic.id} />
      {topic.blocks.map((block, i) => (
        <BlockView key={i} block={block} />
      ))}
      <Button size="lg" variant="tinted" asChild className="self-start">
        <Link to={`/train/${topic.id}`}>Try it</Link>
      </Button>
    </article>
  );
}

/** The rule in the learner's own sentences. */
function Mine({ topic }: { topic: TopicId }) {
  const { data } = useQuery(cardsQuery);
  const mine = (data?.cards ?? [])
    .filter((card) => card.kind === "mistake" && card.topic === topic && card.wrong)
    .slice(0, 3);
  if (!mine.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <Text variant="title-3">Where it caught you</Text>
      <ul className="flex flex-col divide-y divide-separator border-y border-separator">
        {mine.map((card) => (
          <li key={card.id} className="flex items-center gap-3 py-3">
            <div lang="de" className="flex flex-1 flex-col gap-0.5">
              <Text variant="subhead" tone="secondary" className="line-through">
                {card.wrong}
              </Text>
              <Text>{card.front}</Text>
            </div>
            <SayButton text={card.front} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function BlockView({ block }: { block: Block }) {
  if ("p" in block) {
    return (
      <Text>
        <Rich text={block.p} />
      </Text>
    );
  }
  if ("tip" in block) {
    return (
      <div className="flex gap-3 rounded-card bg-das-soft p-5">
        <Lightbulb aria-hidden className="mt-0.5 size-5 shrink-0 text-das-ink" />
        <Text>
          <Rich text={block.tip} />
        </Text>
      </div>
    );
  }
  if ("examples" in block) {
    return (
      <ul className="flex flex-col divide-y divide-separator border-y border-separator">
        {block.examples.map(([de, en]) => (
          <li key={de} className="flex items-center gap-3 py-3">
            <div className="flex flex-1 flex-col">
              <Text variant="title-3" as="p" lang="de" className="font-normal">
                <Rich text={de} />
              </Text>
              <Text variant="subhead" tone="secondary">
                {en}
              </Text>
            </div>
            <SayButton text={de.replaceAll("**", "")} />
          </li>
        ))}
      </ul>
    );
  }
  const { head, rows } = block.table;
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full border-collapse text-left text-body">
        <thead>
          <tr>
            {head.map((cell, i) => (
              <th key={i} scope="col" className="border-b-2 border-ink py-2 pr-4 font-semibold">
                <Rich text={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody lang="de">
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, k) => (
                <td key={k} className="border-b border-separator py-2 pr-4 text-ink-secondary">
                  <Rich text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
