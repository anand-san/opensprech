import type { ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";

import type { ApiError } from "@/shared/api.ts";

import type { AppEnv } from "../types.ts";
import { captureException } from "./posthog.ts";

/** Throw this for any error the caller should see. Everything else becomes a 500. */
export class HttpError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function errorBody(code: string, message: string): ApiError {
  return { error: { code, message } };
}

/** Parse a JSON body with a Zod schema; a bad body is a 400 with the first problem. */
export async function parseJson<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<z.output<T>> {
  const body: unknown = await request.json().catch(() => {
    throw new HttpError(400, "invalid_json", "The request body must be JSON.");
  });
  const result = schema.safeParse(body);
  if (!result.success) {
    const message = result.error.issues[0]?.message ?? "The request body is not valid.";
    throw new HttpError(400, "invalid_body", message);
  }
  return result.data;
}

export const onError: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof HttpError) {
    return c.json(errorBody(error.code, error.message), error.status);
  }
  if (error instanceof HTTPException) {
    return c.json(errorBody("http_error", error.message || "Request failed."), error.status);
  }
  // Unexpected: log it (Workers Logs), report it (PostHog), and say nothing specific.
  console.error(
    error instanceof Error ? (error.stack ?? `${error.name}: ${error.message}`) : error,
  );
  captureException(error, c.get("user")?.id, {
    path: new URL(c.req.url).pathname,
    method: c.req.method,
  });
  return c.json(errorBody("internal_error", "Something went wrong. Please try again."), 500);
};
