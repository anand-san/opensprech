/**
 * The plans people can be on. `free` needs no payment; every other slug is
 * sold through a Polar product whose ID is set per environment in
 * deployment.json (POLAR_PRODUCTS). The server decides what a plan
 * allows (`limits`); the pricing page shows the rest.
 *
 * Reviews, drills and the level check cost nothing to run, so they're never
 * limited. What's limited is what calls a model.
 */
export type Metered = "talk" | "letter" | "exam";
export interface Limit {
  count: number;
  per: "week" | "month" | "day";
}

/**
 * Minutes of live calls. Everything else runs on a free allowance; these cost
 * about 7 cents a minute (Vapi, December 2026), so they're the one thing that is
 * counted to the second. When they're used up, conversations carry on with the
 * device's own voice.
 */
export const GUEST_LIVE_MINUTES = 5;
/**
 * For everybody together in 24 hours, so a busy day can't empty the prepaid credit: about $16.
 * address: for all guests at one internet address, so they leave some for others.
 */
export const LIVE_MINUTES_A_DAY = { all: 240, guests: 120, address: 60 };

/** What somebody gets without an account, ever: one of each. Then we ask them to sign up. */
export const GUEST_LIMITS: Record<Metered, number> = { talk: 1, letter: 1, exam: 1 };

export const PLANS = {
  free: {
    name: "Free",
    price: "€0",
    period: "no card needed",
    description: "Enough to find out whether it works for you.",
    features: [
      "7 conversations a week, fully reviewed",
      "30 minutes of live calls a month with natural voices",
      "After that, conversations in turns with your device's voice",
      "Every feature, every drill, all your cards",
      "2 letters explained a month",
      "5 exam tasks a month with a score, enough for one of each",
    ],
    limits: {
      // Two rounds of a learning plan, and one for whatever comes up
      talk: { count: 7, per: "week" },
      letter: { count: 2, per: "month" },
      exam: { count: 5, per: "month" },
    },
    liveMinutes: 30,
  },
  plus: {
    name: "Plus",
    price: "€9.90",
    period: "a month",
    description: "For the months when it matters.",
    features: [
      "80 minutes of live calls a month with natural voices",
      "Up to 20 conversations a day, in turns once the minutes are used up",
      "Up to 20 exam tasks scored a day",
      "Up to 15 letters explained a day",
    ],
    // Fair use: far above what a person can do in a day, low enough to stop a script
    limits: {
      talk: { count: 20, per: "day" },
      letter: { count: 15, per: "day" },
      exam: { count: 20, per: "day" },
    },
    liveMinutes: 80,
  },
  year: {
    name: "Plus, yearly",
    price: "€69",
    period: "a year",
    description: "The same, for €5.75 a month.",
    features: ["Everything in Plus", "€49.80 less than paying monthly"],
    limits: {
      talk: { count: 20, per: "day" },
      letter: { count: 15, per: "day" },
      exam: { count: 20, per: "day" },
    },
    liveMinutes: 80,
  },
} as const satisfies Record<
  string,
  {
    name: string;
    price: string;
    period: string;
    description: string;
    features: readonly string[];
    limits: Record<Metered, Limit>;
    /** Live calls, a month. */
    liveMinutes: number;
  }
>;

export type PlanSlug = keyof typeof PLANS;
export type PaidPlanSlug = Exclude<PlanSlug, "free">;

export function isPlanSlug(value: string): value is PlanSlug {
  return Object.hasOwn(PLANS, value);
}
