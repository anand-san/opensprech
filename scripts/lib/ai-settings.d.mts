type Json = string | number | boolean | null | Json[] | { [name: string]: Json };
type Fields = Record<string, Json>;

export interface AiSettings {
  AI_BASE_URL: string;
  AI_MODEL: string;
  AI_OPTIONS: { quick: Fields; careful: Fields };
}

export function aiSettings(
  deployment: {
    AI_BASE_URL?: string;
    AI_MODEL?: string;
    AI_OPTIONS?: unknown;
    /** Until December 2026. */
    AI_GATEWAY?: string;
  },
  variables?: Record<string, string | undefined>,
): AiSettings;
