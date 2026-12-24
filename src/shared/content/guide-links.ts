/** The guides (guides.ts) by name only: the front page links to them without loading them. */
export const GUIDE_LINKS = [
  { slug: "doctor", label: "Calling the doctor" },
  { slug: "heating", label: "Calling the landlord" },
  { slug: "anmeldung", label: "Registering your address" },
  { slug: "stay-in-german", label: "When they answer in English" },
] as const;

export type GuideSlug = (typeof GUIDE_LINKS)[number]["slug"];

export const guidePath = (slug: GuideSlug) => `/say/${slug}`;
