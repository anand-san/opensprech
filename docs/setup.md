# Launch and operate

How to run your own copy of OpenSprech on Cloudflare. For trying it on your machine, the [README](../README.md#run-it) is enough.

## Settings

Copy `deployment.example.json` to `deployment.json` and fill in what you use. Git ignores it. For builds elsewhere, put its content into the environment variable `DEPLOYMENT`.

| Setting                | What it is                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `APP_NAME`             | Name of the Worker and the database                                                                    |
| `DOMAIN`               | Where production runs. Its zone has to be in your Cloudflare account; deploying creates the DNS record |
| `PRODUCTION_DOMAINS`   | More domains for production                                                                            |
| `ACCOUNT_ID`           | Your Cloudflare account, if your login sees more than one                                              |
| `RATE_LIMIT_NAMESPACE` | Any number that no other Worker in your account uses                                                   |
| `AI_GATEWAY`           | Name of the [AI Gateway](#ai-model)                                                                    |
| `AI_MODEL`             | The [model](#ai-model) for everything but live calls. Empty: Workers AI                                |
| `VAPI_ORG_ID`          | Your Vapi organization for [live calls](#live-calls)                                                   |
| `EMAIL_FROM`           | Sender of sign-in codes, such as `OpenSprech <hello@example.com>`. See [Email](#email)                 |
| `POSTHOG_TOKEN`        | Public token of your [PostHog](#posthog) project                                                       |
| `POLAR_LIVE`           | `sandbox`, or `production` to take real money. See [Payments](#payments)                               |
| `POLAR_PRODUCTS`       | Product IDs per plan, for the sandbox and for production                                               |
| `SECRETS_STORE_ID`     | Your account's Secrets Store, for previews only. Without it there are no previews                      |
| `PREVIEW_DATABASE_ID`  | Filled in by `npm run provision`                                                                       |

## First deployment

Run `npm run provision`. It creates the production Worker with its database, domain and secrets, and waits until the app answers. With `SECRETS_STORE_ID` set, it prepares [previews](#previews) too. Running it again changes nothing that exists. Later versions go out with `npm run deploy`.

## Before you open it to people

- Fill in `OPERATOR` and `supportEmail` in `src/shared/app.ts`. Until then there is no imprint, and the privacy page doesn't say who is responsible. German law wants both.
- Read `/privacy` and make it true for your copy. Have someone who knows the law look at it.
- Sign the data processing agreements of the services you use, above all the one behind `AI_MODEL`: conversations and letters go there.
- Publish the Google sign-in screen. While it's in testing, only the test users listed there get in.
- To take payments, finish Polar's onboarding, then set `POLAR_LIVE`.

## Secrets

Declare new secrets in `cloudflare.config.ts` and `NAMES` in `src/worker/lib/secrets.ts`. Update `.dev.vars.example` with empty placeholders, local `.dev.vars`, `vitest.config.ts` and `scripts/provision.mjs`.

- Production uses Worker secrets. Update with `npx cf workers secrets update <NAME> --worker <APP_NAME> --text <value>` using a secure variable for the value.
- Previews use a single Secrets Store entry. To resync Polar sandbox credentials from `.dev.vars`, run `npm run provision -- --refresh-preview-secrets`. This replaces the whole entry and signs out all preview users.

## Optional integrations

Leave unused integrations unconfigured. Enable Google or email before opening production sign-up.

### Google sign-in

Create a Google OAuth web client with `https://<domain>/api/auth/callback/google` for each production domain. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in production. For local Google testing add the exact localhost callback and set both values locally. Use email codes on previews.

### Live calls

Without this, conversations run in turns with the device's own voice.

1. Create a [Vapi](https://vapi.ai) account and put its organization ID in `VAPI_ORG_ID`.
2. Set `VAPI_PRIVATE_KEY` in production, and in `.dev.vars` if you want real calls locally. The browser never gets a key: the server starts each call and hands out its address.

A minute costs about 7 cents. What one person gets is `liveMinutes` in `src/shared/plans.ts`, and `LIVE_MINUTES_A_DAY` there is the most that all of them together can use in a day. To give one account more, set `live_minutes` in its `profile` row.

Every call is settled when its conversation ends: its real length is counted, and Vapi's copy of what was said is deleted. An hourly job does that for calls whose browser vanished.

### AI model

`AI_MODEL` is `<provider>/<model>`: a provider set up on the AI Gateway named in `AI_GATEWAY`, with its key stored there, and the name that provider gives the model. Anything that speaks OpenAI's chat completions and reads images works. Leave it empty to use Workers AI only.

Compare models before you switch: `AI_MODEL=<provider>/<model> npm run dev`, then `npm run quality`, `npm run verdicts` and `npm run beginners`.

### Email

Production hides email sign-in until `EMAIL_FROM` is set. On Cloudflare's free plan, codes only reach verified recipients, so Google sign-in is the free way to let everybody in.

Set up your domain in Cloudflare Email Sending, after checking the mail records it already has. Then set `EMAIL_FROM` and deploy. Codes for `@example.com` always go to Worker logs.

### PostHog

Create an EU project. Set `POSTHOG_TOKEN` to its public project token. Enable **Settings → Web analytics → Cookieless tracking** for anonymous events. Test with a normal browser because automated sessions may be filtered.

### Payments

Use `polar auth list` and set `SANDBOX_ORG` to the sandbox organization ID. Pass its ID explicitly to every command. Create one product per paid plan: `plus` (monthly) and `year` (yearly). The token requires browser approval. Handle the token and webhook signing secret as credentials.

```bash
polar products create --org "$SANDBOX_ORG" --name "OpenSprech Plus" \
  --recurring-interval month --prices '[{"amount_type":"fixed","price_amount":990,"price_currency":"eur","tax_behavior":"inclusive"}]'
polar products create --org "$SANDBOX_ORG" --name "OpenSprech Plus, yearly" \
  --recurring-interval year --prices '[{"amount_type":"fixed","price_amount":6900,"price_currency":"eur","tax_behavior":"inclusive"}]'
polar auth token --org "$SANDBOX_ORG" --scope customers:read --scope customers:write \
  --scope checkouts:write --scope customer_sessions:write
polar webhooks create_webhook_endpoint --org "$SANDBOX_ORG" --format raw --api-version 2026-10 \
  --url "https://<domain>/api/auth/polar/webhooks" --events customer.state_changed
```

The prices include tax, because €9.90 has to be what people in Germany pay. Polar wants a price in the organization's default currency too.

For the sandbox, set `POLAR_PRODUCTS.sandbox.plus` and `.year` to the product IDs. Set `POLAR_ACCESS_TOKEN` and `POLAR_WEBHOOK_SECRET` in production and locally, then [sync previews](#secrets). Webhooks target production. Previews refresh billing after checkout.

For local webhooks, use `polar webhook listen --org "$SANDBOX_ORG" --print-secret` for the local signing secret and forward with `polar webhook listen http://localhost:<port>/api/auth/polar/webhooks --org "$SANDBOX_ORG"`.

To take real money, repeat this for the live organization, set `POLAR_PRODUCTS.production` and `POLAR_LIVE`, and replace the credentials in production. Keep local and preview credentials on sandbox.

## Previews

Previews of branches are off (`previews: false` in `cloudflare.config.ts`), because they'd be public at `<branch>.<DOMAIN>`. Put `*.<DOMAIN>` behind Cloudflare Access, then turn them on. They share one database, separate from production.

## Operations

With previews on, `npx cf previews deploy --preview-name <name>` makes one, and `npx cf previews delete <name> --worker <APP_NAME> --force` removes it.

The browser tests can check a deployed copy too. Signed in, they set the test account's level and open every screen, but start no conversation. Set `url` to its address and keep the cookie private.

```bash
(
  cookie="$(npm run -s sign-in -- "$url")" && test -n "$cookie" &&
    E2E_URL="$url" E2E_COOKIE="$cookie" npm run e2e
)
```

- Stream Worker logs with `npm run logs`. Check PostHog for exceptions and AI calls. The AI gateway keeps no log, on purpose.
- See how it's going with `npm run numbers` (`-- 7` for a week): first the five numbers to watch (who spoke, what was misheard, who came back, what a person costs, who pays), then the rest, and what people wrote to us.
- Query D1 with `npm run db -- --local "SELECT 1"` (read-only) or `--preview`. **Omitting the flag targets production.**

### Rollback

Confirm the previous version is compatible with current migrations. Set `APP_NAME` to the Worker name and list versions with `npx cf workers versions list --worker "$APP_NAME"`. To go back, run this, and revert the bad commit before the next deploy.

```bash
npx cf workers deployments create --worker "$APP_NAME" --strategy percentage \
  --versions '[{"version_id":"<earlier id>","percentage":100}]'
```

The database stays as it is. Restoring it would throw away everything written since.
