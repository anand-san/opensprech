/** What the product is called and how people reach you. Shown in the UI and emails. */
export const APP = {
  name: "Moin",
  tagline: "Practise the German conversations you'll really have, and fix what goes wrong.",
  supportEmail: "",
} as const;

/**
 * Who runs this, for the imprint and the privacy page. German law wants a real
 * name and address before anyone can pay, so production needs these filled in.
 */
export const OPERATOR = {
  name: "",
  street: "",
  city: "",
  country: "Germany",
  /** Leave empty for a small business without one. */
  vatId: "",
} as const;

/** Whether the lines above are filled in. Until then there is no imprint, and no link to one. */
export const HAS_OPERATOR = [OPERATOR.name, OPERATOR.street, OPERATOR.city, APP.supportEmail].every(
  (line: string) => line !== "",
);
