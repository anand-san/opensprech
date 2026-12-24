import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  Button,
  List,
  ListItem,
  ListSection,
  PageHeader,
  Skeleton,
} from "@/design-system";
import { type Metered, PLANS, type PlanSlug } from "@/shared/plans.ts";

import { PlanCards } from "../components/PlanCards.tsx";
import { api } from "../lib/api.ts";
import { track } from "../lib/analytics.ts";
import { authClient } from "../lib/auth.ts";
import { billingQuery, configQuery, todayQuery } from "../lib/queries.ts";

const USAGE: { key: Metered; name: string }[] = [
  { key: "talk", name: "Conversations" },
  { key: "exam", name: "Exam tasks" },
  { key: "letter", name: "Letters" },
];

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "long" });

/**
 * The plan, the way to upgrade (Polar checkout) and the way to manage or
 * cancel (Polar's customer portal). Polar sends people back here with
 * ?checkout_id=…; the plan is then pulled from Polar right away, since its
 * webhook can take a few seconds.
 */
export function BillingPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { data: config } = useQuery(configQuery);
  const { data: billing, isPending } = useQuery(billingQuery);
  const { data: session } = authClient.useSession();
  const [redirecting, setRedirecting] = useState<PlanSlug | "portal">();

  // A payment can take a few seconds to turn into a subscription
  const refresh = useMutation({
    mutationFn: async () => {
      for (let attempt = 1; ; attempt++) {
        const data = await api.refreshBilling();
        if (data.plan !== "free" || attempt === 6) return data;
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    },
    retry: 2,
    onSuccess: (data) => {
      queryClient.setQueryData(billingQuery.queryKey, data);
      void queryClient.invalidateQueries({ queryKey: ["today"] });
      if (data.plan !== "free") toast.success(`You're on ${PLANS[data.plan].name}. Thank you!`);
    },
  });
  const waiting = refresh.isError || (refresh.isSuccess && billing?.plan === "free");

  const checkoutId = params.get("checkout_id");
  useEffect(() => {
    if (!checkoutId) return;
    track("checkout completed");
    refresh.mutate();
    setParams({}, { replace: true });
    // Run once per return from checkout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutId]);

  async function upgrade(plan: PlanSlug) {
    setRedirecting(plan);
    track("checkout started", { plan });
    const { error } = await authClient.checkout({ slug: plan });
    if (error) {
      setRedirecting(undefined);
      toast.error(error.message ?? "Checkout didn't open. Try again.");
    }
  }

  async function manage() {
    setRedirecting("portal");
    const { error } = await authClient.customer.portal();
    if (error) {
      setRedirecting(undefined);
      toast.error(error.message ?? "The billing portal didn't open. Try again.");
    }
  }

  const { data: today } = useQuery(todayQuery);
  const paymentsOn = config?.payments.enabled ?? false;
  const current = billing?.plan;

  return (
    <>
      <PageHeader
        title="Your plan"
        description="Free for as long as you like. Plus for the months when it matters."
        actions={
          current && current !== "free" ? (
            <Button variant="tinted" loading={redirecting === "portal"} onClick={manage}>
              Manage subscription
            </Button>
          ) : undefined
        }
      />

      {!paymentsOn && config && (
        <Alert tone="info">
          <AlertDescription>
            {config.environment === "production"
              ? "Plus isn't on sale yet. Everything on the free plan works."
              : 'Payments are off here: Polar secrets aren\'t set (docs/setup.md, "Payments").'}
          </AlertDescription>
        </Alert>
      )}

      {waiting && (
        <Alert tone="info">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            Your payment is still on its way. Plus starts by itself as soon as it's here.
            <Button size="sm" variant="tinted" onClick={() => refresh.mutate()}>
              Look again
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {isPending || refresh.isPending ? (
        <Skeleton className="h-24 w-full rounded-card" />
      ) : (
        billing && (
          <ListSection title="Current plan">
            <List>
              <ListItem title="Plan" trailing={PLANS[billing.plan].name} />
              {today &&
                billing.plan === "free" &&
                USAGE.map(({ key, name }) => {
                  const { used, limit, per } = today.allowance[key];
                  return (
                    <ListItem
                      key={key}
                      title={name}
                      trailing={`${used} of ${limit} used this ${per}`}
                    />
                  );
                })}
              {today?.live && (
                <ListItem
                  title="Live calls"
                  trailing={`${today.live.used} of ${today.live.limit} minutes used ${today.live.per === "guest" ? "without an account" : "this month"}`}
                />
              )}
              {billing.currentPeriodEnd && (
                <ListItem
                  title={billing.cancelAtPeriodEnd ? "Ends on" : "Renews on"}
                  trailing={dateFormat.format(new Date(billing.currentPeriodEnd))}
                />
              )}
            </List>
          </ListSection>
        )
      )}

      <PlanCards
        current={current}
        soon={config !== undefined && !paymentsOn && (!current || current === "free")}
        action={(plan) =>
          // Changing between paid plans happens in Polar's portal, so nobody pays twice
          plan === "free" || current !== "free" ? null : session?.user.isAnonymous ? (
            <Button className="w-full" asChild>
              <Link to="/sign-in">Sign in for free first</Link>
            </Button>
          ) : (
            <Button
              className="w-full disabled:opacity-85"
              disabled={!paymentsOn || !config?.payments.plans.includes(plan)}
              loading={redirecting === plan}
              onClick={() => void upgrade(plan)}
            >
              {plan === "year" ? "Get Plus for a year" : "Get Plus"}
            </Button>
          )
        }
      />
    </>
  );
}
