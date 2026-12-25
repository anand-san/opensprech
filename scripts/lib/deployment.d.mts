type Products = Record<"plus" | "year", string>;

export const deployment: {
  APP_NAME: string;
  DOMAIN: string;
  PRODUCTION_DOMAINS: string[];
  ACCOUNT_ID: string;
  RATE_LIMIT_NAMESPACE: string;
  AI_BASE_URL: string;
  AI_MODEL: string;
  AI_OPTIONS: { quick?: Record<string, unknown>; careful?: Record<string, unknown> };
  VAPI_ORG_ID: string;
  EMAIL_FROM: string;
  POSTHOG_TOKEN: string;
  POLAR_LIVE: "sandbox" | "production";
  POLAR_PRODUCTS: Record<"sandbox" | "production", Products>;
  SECRETS_STORE_ID: string;
  PREVIEW_DATABASE_ID: string;
};

export function saveSetting(name: string, value: unknown): void;
