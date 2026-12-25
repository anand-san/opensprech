# Working in this repo

OpenSprech helps people practise spoken German. [PRODUCT.md](PRODUCT.md) says what it is and why, [setup](docs/setup.md) how to launch and run it.

## Local development

Use a Node version supported by `package.json` (e.g. 24.22). Run `npm ci` in a fresh checkout and `npx playwright install chromium` once per machine. Keep install scripts disabled.

Check Cloudflare login with `npx cf whoami`. Leave `CLOUDFLARE_API_TOKEN` unset. Dev uses local D1 and remote Workers AI. Run `npm run dev` and use the printed URL. Request an email code, then read it locally at `GET /api/dev/sign-in-code?email=…`.

## Changing features

- Mount Hono routers from `src/worker/routes/` in `src/worker/index.ts`. Preserve `sameOrigin`. Use `requireUser` for private routes and `rateLimit` for writes and expensive calls. Filter all user data by `user_id`, including updates and deletes.
- Validate JSON with `parseJson` and Zod in `src/shared/schemas.ts`. Use `HttpError` for user-facing errors. Import contracts from `src/shared/api.ts` with `import type`. Keep shared code independent of browser and Worker globals.
- Enforce `src/shared/plans.ts` limits on the server with `limitsFor(plan)` and atomic writes. Rate limits are approximate.
- Append `migrations/NNNN_name.sql`. The Worker applies migrations automatically. Keep them compatible with the previous release. After Better Auth changes, run `npm run db:auth-migration` and commit any generated SQL.
- Read [secrets](docs/setup.md#secrets) with `secret()` from `src/worker/lib/secrets.ts`. Never commit or print credentials. Across Worker requests, cache completed values only. Sharing pending promises can break later requests.
- Route AI through `structured()`, `streamReply()` and `transcribe()` in `src/worker/lib/ai.ts`. Set `careful` where being right matters more than being quick: the model then thinks first. Conversations are private, so Cloudflare's gateway keeps no log of them and events never contain their text. Keep it so.
- Use `capture` on the server and `track` in the browser. Exclude email and user content from event properties. Identify a browser only with consent and only by user ID. Never record the screen: people tell OpenSprech private things.
- Read the [san-ui rules](https://ui.sandilya.dev/llms.txt) before UI work. Import from `@/design-system`, use semantic colors, `Text` and labeled `Field` controls. Keep vendored components unchanged. Signed-in pages go in `PAGES` (`src/client/pages.ts`), which loads them separately and ahead of the first click.

## Spending

- Never raise, bypass or reset a spending or usage limit (`LIVE_MINUTES_A_DAY`, `CALLS_A_DAY` and the like) to keep testing, not even in a test copy or for a moment. Ask first. "Don't worry about credits" doesn't change this.
- `npm run quality`, `verdicts` and `beginners` and real calls cost money. Run only the cases a change affects, and ask before a full run or a series of calls. Limits count per local database, so each worktree starts at zero: they don't protect you here.
- In an autonomous run, agree on a budget first. When it's used up, stop and report what was spent.

## Verification

1. Use `test/helpers.ts` to cover success, signed-out access, invalid input, ownership and applicable plan limits. Extend `e2e/smoke.e2e.ts` for new screens and workflows. Browser tests run at phone width. Tag one `@look` only if it shows a new main screen: it then runs in light and dark on a computer too. `@desktop` adds only light.
2. Run `npm run check && npm test && npm run build && npm run e2e`. Repeat E2E immediately after auth or test infrastructure changes.
3. For bindings, secrets, domains, payments or email, [test a deployed preview](docs/setup.md#operations).
4. Inspect light, dark and phone screenshots in `test-results/e2e/screens/`. Report results, screenshot paths and any gaps.

## This product

For adults who live in Germany or are about to, A1 to B2, who know more German than they dare to speak. The loop is **speak, fix, keep**, and it closes: words you kept come back in a conversation written around them.

- **Conversations** are live calls through Vapi (`src/worker/lib/live.ts`, `src/client/voice/live-call.ts`). When minutes, key or connection are missing, and for typing, they run in turns instead: microphone to WAV, Whisper, the chat model, the device's own German voice (`conversation.ts`). Both save the same turns, so the review doesn't know the difference. Before dialling, the browser listens to the room for a moment: only where people talk does the call run with Vapi's filter, because in a quiet room it swallows quiet words, and without it in a café the next table ends up in the transcript. Now and then the line loses a sentence. The browser keeps the last half minute of sound in memory, and if no words arrive, Whisper listens to it (`listenAgain`). Recordings are never stored, and Vapi's copy is deleted when a conversation ends. The privacy page promises that, so keep it true.
- **Live calls cost real money**, about 7 cents a minute, also in development. `liveMinutes` in `plans.ts` limits a person, `LIVE_MINUTES_A_DAY` everybody together. Tests use a scripted line (`line-fake.ts`), so they're free. `latest-only.ts` keeps people from hearing two answers when they add something after a pause. After changing it, or who listens and speaks, hold real calls with short additions about a second after a sentence.
- **Who writes along** in a call is chosen in `hearing()` (`live.ts`), and gets the words that are likely in the scene (`likely-words.json`). A new scene needs its own list there. After changing the recognizer, hold real calls with accents, pauses and interruptions: the constants at the top of `live-call.ts` depend on how soon its words arrive.
- **Prompts** live in `src/worker/lib/talk-prompt.ts` and `review.ts`. After changing one, hold a real conversation with `npm run dev`. The tests use scripted answers (`PW_TEST=1`, `ai-fake.ts`) and can't tell you whether a prompt got worse. `npm run quality` can: it counts how many planted mistakes the review finds, how much good German it wrongly corrects, and whether misheard words are taught or real mistakes excused. `npm run verdicts` checks that "Got it done" is fair.
- **Somebody comes back:** `src/worker/content/sequels.ts` has what happens after some scenes, with the same person, who remembers what was agreed (`src/worker/lib/sequels.ts`).
- **A conversation counts** once the learner has said something (`emptyTalks`), so nobody pays for looking.
- **Corrections** must quote what was said and never be invented. Words that were probably misheard never become a correction, a card or a line on the sheet (`src/worker/lib/heard.ts`): the review shows them, and "I did say that" brings their corrections back. Whole sentences are checked again before they go on a card. Exam scores are always a range and never sound like an official result. OpenSprech has no connection to Goethe, telc or BAMF, and all tasks are our own. On cards and on the sheet, corrections are put back into whole sentences (`src/shared/german/corrected.ts`). What the learner says was misheard goes to `dismissed`.
- **Guides** (`src/shared/content/guides.ts`, at `/say/…`) are public. The build writes each one as an HTML file too, so search engines can read it.
- **Articles** (`src/client/articles`, their names in `src/shared/content/article-links.ts`, at `/blog/…`) work the same way. Every fact about somebody else's product needs its source next to it and the day it was read. Don't change that day without reading them all again. `npm run article-pictures` takes the pictures of the app again.
- **Learning plans** come from code too (`src/worker/lib/learning-plan.ts`), not from a model. Which scenes, drills and words belong to what's coming up is in `src/shared/content/needs.ts`: add a new scene there, or no plan will pick it. What somebody needs German for can say something about their health, so it never goes into events or logs.
- **Drills** come from code (`src/shared/german`, `training`), not from a model: free, instant and always right. New forms need a test.
- **Models:** `AI_MODEL` at `AI_BASE_URL` in `deployment.json` ([settings](docs/setup.md#ai-model)) does everything except live calls and turning speech into text. Any OpenAI-compatible API works, so send only what's part of that API; the rest goes in `AI_OPTIONS`. If it fails or isn't set, a model on Workers AI takes over, within 10,000 free neurons a day. Which provider our own copy uses stays out of code, logs, events and commits: they say "custom". `CALLS_A_DAY` and `GUEST_BUDGET` stop one account, or all guests, from using everything up. The privacy page doesn't name AI providers.
- **Look:** der is a blue circle, die a red square, das a yellow triangle, always shape and color together. Portraits and posters are drawn from a seed in `src/client/art`. Its colors are in `src/client/art.css`, which has to load after san-ui's theme.
- **Words in the UI:** English with German where it's part of the practice. Explanations come in the learner's language, so give them `dir="auto"` (the `Explained` component does). No streaks, no guilt.
