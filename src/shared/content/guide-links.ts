/** The guides (guides.ts) by name only: the front page and the tab's title need these without loading the rest. */
export const GUIDE_LINKS = [
  {
    slug: "doctor",
    label: "Calling the doctor",
    title: "Doctor's appointment in German: what to say on the phone",
  },
  {
    slug: "heating",
    label: "Calling the landlord",
    title: "Heating broken: calling the landlord in German",
  },
  {
    slug: "anmeldung",
    label: "Registering your address",
    title: "Anmeldung: the German you need at the Bürgeramt",
  },
  {
    slug: "stay-in-german",
    label: "When they answer in English",
    title: "They answer in English: how to stay in German",
  },
  {
    slug: "gemeinsam-etwas-planen",
    label: "The B1 speaking exam",
    title: "Gemeinsam etwas planen: what to say in the B1 exam",
  },
  {
    slug: "calling-in-sick",
    label: "Calling in sick",
    title: "How to call in sick in German, by phone or message",
  },
  {
    slug: "job-interview",
    label: "A job interview",
    title: "Job interview in German: questions and answers",
  },
] as const;

export type GuideSlug = (typeof GUIDE_LINKS)[number]["slug"];

export const guidePath = (slug: GuideSlug) => `/say/${slug}`;

export const guideTitle = (slug: GuideSlug) => GUIDE_LINKS.find((l) => l.slug === slug)!.title;
