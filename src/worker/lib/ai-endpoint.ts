/**
 * Where model calls go: any server that speaks OpenAI's chat completions
 * (AI_BASE_URL in deployment.json). The address only ever comes from there,
 * and scripts/lib/ai-settings.mjs has checked it.
 *
 * Cloudflare's AI Gateway is one of them. A gateway in the Worker's own
 * account needs no key: the AI binding is already signed in, and the
 * provider's key is stored on the gateway.
 */
const GATEWAY = "gateway.ai.cloudflare.com";

export interface Endpoint {
  url: string;
  headers: Record<string, string>;
  /** Through the AI binding instead of the internet. */
  binding: boolean;
}

export function endpoint(
  settings: Pick<Env, "ACCOUNT_ID" | "AI_BASE_URL" | "APP_ENV" | "APP_NAME">,
  key: string,
): Endpoint {
  const base = settings.AI_BASE_URL.replace(/\/+$/, "");
  const { hostname, pathname } = new URL(base);
  const url = `${base}/chat/completions`;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (hostname !== GATEWAY) {
    if (key) headers.authorization = `Bearer ${key}`;
    return { url, headers, binding: false };
  }
  Object.assign(headers, {
    // What people say and write is private
    "cf-aig-collect-log": "false",
    // Only ever with a key of our own, never billed through Cloudflare
    "cf-aig-no-wholesale": "true",
    "cf-aig-metadata": JSON.stringify({ app: settings.APP_NAME, environment: settings.APP_ENV }),
  });
  if (key) {
    // The gateway's own token. It would pass an Authorization header on to the provider
    headers["cf-aig-authorization"] = `Bearer ${key}`;
    return { url, headers, binding: false };
  }
  // /v1/<account>/<gateway>/<provider>
  const [account, ...rest] = pathname.split("/").slice(2);
  if (!account || account !== settings.ACCOUNT_ID) return { url, headers, binding: false };
  return {
    url: `https://workers-binding.ai/ai-gateway/gateways/${rest.join("/")}/chat/completions`,
    headers,
    binding: true,
  };
}
