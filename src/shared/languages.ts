/** Languages explanations can be written in. German sentences always stay German. */
export const LANGUAGES = {
  en: { name: "English", own: "English" },
  de: { name: "simple German", own: "Einfaches Deutsch" },
  hi: { name: "Hindi", own: "हिन्दी" },
  tr: { name: "Turkish", own: "Türkçe" },
  ar: { name: "Arabic", own: "العربية", rtl: true },
  uk: { name: "Ukrainian", own: "Українська" },
  ru: { name: "Russian", own: "Русский" },
  pl: { name: "Polish", own: "Polski" },
  ro: { name: "Romanian", own: "Română" },
  es: { name: "Spanish", own: "Español" },
  fr: { name: "French", own: "Français" },
  it: { name: "Italian", own: "Italiano" },
  pt: { name: "Portuguese", own: "Português" },
  fa: { name: "Persian", own: "فارسی", rtl: true },
  vi: { name: "Vietnamese", own: "Tiếng Việt" },
  zh: { name: "Simplified Chinese", own: "简体中文" },
} as const satisfies Record<string, { name: string; own: string; rtl?: true }>;

export type LanguageCode = keyof typeof LANGUAGES;
export const LANGUAGE_CODES = Object.keys(LANGUAGES) as LanguageCode[];

export function isRtl(code: LanguageCode): boolean {
  return "rtl" in LANGUAGES[code];
}
