/** What the product is called and how people reach you. Shown in the UI and emails. */
export const APP = {
  name: "OpenSprech",
  tagline: "Practise the German conversations you'll really have, and fix what goes wrong.",
  /** Shown in the footer, the settings and the privacy page. Put your own in your copy, or leave it empty. */
  supportEmail: "support@opensprech.de" as string,
} as const;

/** A page's title with the app's name after it, as long as search results show all of it. */
export function withName(title: string): string {
  const full = `${title} · ${APP.name}`;
  return full.length <= 60 ? full : title;
}

/** The licence (AGPL) asks for this link: whoever uses the app can get its source. Change it in your copy. */
export const SOURCE_CODE = "https://github.com/anand-san/opensprech";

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
