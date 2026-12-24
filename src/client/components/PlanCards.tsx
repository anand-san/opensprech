import { Check } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Badge, Card, Tabs, TabsContent, TabsList, TabsTrigger, Text } from "@/design-system";
import { type PaidPlanSlug, PLANS, type PlanSlug } from "@/shared/plans.ts";

const SOON = [
  "More live calls with natural voices",
  ...PLANS.plus.features.filter((feature) => !feature.includes("minutes")),
];

/**
 * Free and Plus side by side. Plus comes by the month or the year: one plan,
 * two ways to pay. `action` renders each card's button.
 */
export function PlanCards({
  current,
  soon = false,
  action,
}: {
  current?: PlanSlug | undefined;
  /** Plus can't be bought yet: no price, and nothing we might not keep. */
  soon?: boolean;
  action: (plan: PlanSlug) => ReactNode;
}) {
  const [paid, setPaid] = useState<PaidPlanSlug>(current === "year" ? "year" : "plus");
  const plan = PLANS[paid];
  return (
    <div className="grid gap-4 md:grid-cols-[2fr_3fr]">
      <Card className="gap-6 p-6 md:p-8">
        <Head name={PLANS.free.name} yours={current === "free"} text={PLANS.free.description} />
        <Price price={PLANS.free.price} period={PLANS.free.period} />
        <Features list={PLANS.free.features} />
        <div className="mt-auto">{action("free")}</div>
      </Card>
      <Card variant="accent" className="gap-6 p-6 md:p-8">
        <Head
          name="Plus"
          yours={current === "plus" || current === "year"}
          text={PLANS.plus.description}
        />
        {soon ? (
          <>
            <Text as="p" variant="title-1">
              Opens soon
            </Text>
            <Features list={SOON} />
            <Text variant="headline" className="mt-auto">
              Everything on the free plan works today.
            </Text>
          </>
        ) : (
          <>
            <Tabs value={paid} onValueChange={(value) => setPaid(value as PaidPlanSlug)}>
              <TabsList aria-label="How to pay" className="w-full sm:w-72">
                <TabsTrigger value="plus">Monthly</TabsTrigger>
                <TabsTrigger value="year">Yearly</TabsTrigger>
              </TabsList>
              <TabsContent value={paid} tabIndex={-1} className="flex flex-col gap-1">
                <Price price={plan.price} period={plan.period} />
                <Text variant="subhead">
                  {paid === "year"
                    ? "That's €5.75 a month, 42% less than paying monthly."
                    : "Cancel any time. It runs until the end of the month you paid for."}
                </Text>
              </TabsContent>
            </Tabs>
            <Features list={PLANS.plus.features} />
            <div className="mt-auto">{action(paid)}</div>
          </>
        )}
      </Card>
    </div>
  );
}

function Head({ name, yours, text }: { name: string; yours: boolean; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <Text variant="title-2" as="h3">
          {name}
        </Text>
        {yours && <Badge tone="neutral">Your plan</Badge>}
      </div>
      <Text variant="subhead">{text}</Text>
    </div>
  );
}

function Price({ price, period }: { price: string; period: string }) {
  return (
    <p className="flex items-baseline gap-2">
      <Text as="span" variant="display" numeric>
        {price}
      </Text>
      <Text as="span" variant="subhead">
        {period}
      </Text>
    </p>
  );
}

function Features({ list }: { list: readonly string[] }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {list.map((feature) => (
        <li key={feature} className="flex gap-2.5">
          <Check aria-hidden className="mt-0.5 size-4.5 shrink-0" />
          <Text as="span">{feature}</Text>
        </li>
      ))}
    </ul>
  );
}
