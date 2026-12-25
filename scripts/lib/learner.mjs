/** What the scripts share that talk to `npm run dev` like a learner would. */
import { devPort } from "./dev-port.ts";

const BASE = process.env.BASE_URL ?? `http://localhost:${devPort()}`;

/** Somebody new, with their own cookies: Free only allows a few conversations a week. */
export async function newLearner(level, language, index) {
  let cookie = "";
  async function call(path, init = {}) {
    const response = await fetch(BASE + path, {
      ...init,
      headers: { origin: BASE, cookie, ...init.headers },
    });
    for (const line of response.headers.getSetCookie()) {
      const pair = line.split(";")[0];
      const name = pair.split("=")[0];
      const others = cookie.split("; ").filter((c) => c && !c.startsWith(`${name}=`));
      cookie = [...others, pair].join("; ");
    }
    return response;
  }
  const email = `quality-${Date.now()}-${index}@example.com`;
  // The dev server gives out 30 codes a minute
  while (
    (await call("/api/auth/email-otp/send-verification-otp", send({ email, type: "sign-in" })))
      .status === 429
  )
    await new Promise((resolve) => setTimeout(resolve, 61_000));
  let code;
  for (let i = 0; i < 30 && !code; i++) {
    const response = await call(`/api/dev/sign-in-code?email=${email}`);
    if (response.ok) code = (await response.json()).code;
    else await new Promise((resolve) => setTimeout(resolve, 200));
  }
  await call("/api/auth/sign-in/email-otp", send({ email, otp: code }));
  await call("/api/profile", send({ level, language, onboarded: true }, "PATCH"));
  return call;
}

export const send = (body, method = "POST") => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/**
 * One by one it would take ten minutes. All at once is more than the provider answers
 * in a minute, and then the backup is what gets measured.
 */
const AT_ONCE = 8;
export async function each(list, work) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const at = next++;
      results[at] = await work(list[at]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return results;
}
