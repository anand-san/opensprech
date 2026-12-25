/**
 * Reads AI_BASE_URL, AI_MODEL and AI_OPTIONS and says what's wrong with them
 * before anything is built. An environment variable of the same name wins over
 * deployment.json, to compare models: `AI_MODEL=… npm run dev`.
 */
const LOCAL = ["localhost", "127.0.0.1", "[::1]"];
/** These belong to the call itself. */
const TAKEN = ["model", "messages", "stream"];

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

export function aiSettings(deployment, variables = {}) {
  const base = (variables.AI_BASE_URL ?? deployment.AI_BASE_URL ?? "").trim();
  const model = (variables.AI_MODEL ?? deployment.AI_MODEL ?? "").trim();
  // Without this, an older deployment.json would quietly lose its model
  if (deployment.AI_GATEWAY && model && !base) {
    throw new Error(
      'AI_GATEWAY is gone from deployment.json: set AI_BASE_URL instead. See "AI model" in docs/setup.md.',
    );
  }
  if (base) checkAddress(base);
  return { AI_BASE_URL: base, AI_MODEL: model, AI_OPTIONS: options(deployment, variables) };
}

function checkAddress(base) {
  // Never the address itself: somebody may have put a key in it
  const wrong = (what) => new Error(`AI_BASE_URL ${what}. Example: https://api.openai.com/v1`);
  const url = URL.canParse(base) ? new URL(base) : null;
  if (!url) throw wrong("isn't a web address");
  if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL.includes(url.hostname))) {
    throw wrong("has to start with https://, except on localhost");
  }
  if (url.username || url.password) throw wrong("has a password in it. Keys go in AI_API_KEY");
  if (/[?#]/.test(base)) throw wrong("can't have a ? or # in it");
  if (/\/chat\/completions\/*$/.test(url.pathname)) {
    throw wrong("is the part before /chat/completions");
  }
}

function options(deployment, variables) {
  let given = deployment.AI_OPTIONS ?? {};
  if (variables.AI_OPTIONS) {
    try {
      given = JSON.parse(variables.AI_OPTIONS);
    } catch {
      throw new Error("AI_OPTIONS isn't valid JSON.");
    }
  }
  if (!isObject(given)) throw new Error('AI_OPTIONS has to be { "quick": {…}, "careful": {…} }.');
  for (const [when, fields] of Object.entries(given)) {
    if (when !== "quick" && when !== "careful") {
      throw new Error(`AI_OPTIONS only knows "quick" and "careful", not "${when}".`);
    }
    if (!isObject(fields)) throw new Error(`AI_OPTIONS.${when} has to be an object.`);
    const taken = TAKEN.find((name) => name in fields);
    if (taken) throw new Error(`AI_OPTIONS.${when} can't set "${taken}".`);
  }
  return { quick: given.quick ?? {}, careful: given.careful ?? {} };
}
