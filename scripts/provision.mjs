#!/usr/bin/env node
// Sets up everything a product needs on Cloudflare. Safe to run again.
//
//   npm run provision
//
// 1. The Preview database (<name>-preview), with its ID written into
//    deployment.json.
// 2. The Previews' secrets: one JSON secret in the account's Secrets Store
//    (<name>-preview) with a fresh BETTER_AUTH_SECRET, and the Polar sandbox
//    values and AI_API_KEY from .dev.vars, since Previews and local development
//    share them. Use --refresh-preview-secrets to sync changes. Rewriting it
//    signs everyone out of Previews.
// 3. The first production deploy, when the Worker doesn't exist yet: creates
//    the database, the custom domain (DNS record and certificate) and the
//    secrets (a fresh BETTER_AUTH_SECRET, the optional ones empty, except
//    AI_API_KEY, which you add if your endpoint needs it). Later versions go
//    out with `npm run deploy`. Change production secrets with
//    `npx cf workers secrets update <NAME> --worker <name> --text <value>`.
// 4. Waits until https://<DOMAIN>/api/health answers.
//
// Steps 1 and 2 only run with SECRETS_STORE_ID set.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { deployment, saveSetting } from "./lib/deployment.mjs";
import { cf, cfOrExit, randomSecret, readDevVars, waitForHealth } from "./lib/project.mjs";

const app = deployment.APP_NAME;
const domain = deployment.DOMAIN;
const storeId = deployment.SECRETS_STORE_ID;

if (domain.endsWith("example.com")) {
  console.error("Copy deployment.example.json to deployment.json and fill in your DOMAIN first.");
  process.exit(1);
}
if (process.env.CLOUDFLARE_API_TOKEN) {
  console.error(
    "CLOUDFLARE_API_TOKEN is set, so cf would use it instead of your login. Unset it first.",
  );
  process.exit(1);
}
const whoami = cf(["whoami"]);
if (!whoami.json?.authenticated) {
  console.error("cf isn't logged in. Run: npx cf login");
  process.exit(1);
}

const previewDb = `${app}-preview`;
if (storeId) preparePreviews();
else console.log("– No previews: SECRETS_STORE_ID is empty in deployment.json.");

function preparePreviews() {
  // 1. Preview database
  let previewDbId = deployment.PREVIEW_DATABASE_ID;
  if (previewDbId) {
    console.log(`✓ Preview database: ${previewDb} (${previewDbId})`);
  } else {
    const existing = cfOrExit(["d1", "list"], "list D1 databases").json ?? [];
    const found = existing.find((db) => db.name === previewDb);
    if (found) {
      previewDbId = found.uuid;
    } else {
      const created = cfOrExit(["d1", "create", "--name", previewDb], `create ${previewDb}`);
      previewDbId = created.json?.uuid;
      if (!previewDbId) {
        console.error(`Created ${previewDb}, but couldn't read its ID:\n${created.text}`);
        process.exit(1);
      }
    }
    saveSetting("PREVIEW_DATABASE_ID", previewDbId);
    console.log(`✓ Preview database: ${previewDb}, ID written to deployment.json`);
  }

  // 2. Preview secrets
  const secretName = `${app}-preview`;
  const secrets =
    cfOrExit(
      ["secrets-store", "secrets", "list", "--store-id", storeId],
      "list Secrets Store secrets",
    ).json ?? [];
  const existingSecret = secrets.find((s) => s.name === secretName);
  if (existingSecret && !process.argv.slice(2).includes("--refresh-preview-secrets")) {
    console.log(
      `✓ Kept ${secretName}. To sync Polar and sign out Preview users, pass --refresh-preview-secrets.`,
    );
  } else {
    const devVars = readDevVars();
    const previewSecrets = JSON.stringify({
      BETTER_AUTH_SECRET: randomSecret(),
      POLAR_ACCESS_TOKEN: devVars.POLAR_ACCESS_TOKEN ?? "",
      POLAR_WEBHOOK_SECRET: devVars.POLAR_WEBHOOK_SECRET ?? "",
      AI_API_KEY: devVars.AI_API_KEY ?? "",
    });
    if (existingSecret) {
      cfOrExit(
        [
          "secrets-store",
          "secrets",
          "edit",
          existingSecret.id,
          "--store-id",
          storeId,
          "--body",
          JSON.stringify({ value: previewSecrets }),
        ],
        `update the ${secretName} secret`,
      );
    } else {
      cfOrExit(
        [
          "secrets-store",
          "secrets",
          "create",
          storeId,
          "--body",
          JSON.stringify([
            {
              name: secretName,
              value: previewSecrets,
              scopes: ["workers"],
              comment: `Secrets for ${app}'s Previews, as JSON. Written by npm run provision.`,
            },
          ]),
        ],
        `create the ${secretName} secret`,
      );
    }
    const polarOn = Boolean(devVars.POLAR_ACCESS_TOKEN && devVars.POLAR_WEBHOOK_SECRET);
    console.log(
      `✓ Preview secrets: ${secretName} in the Secrets Store (payments on Previews: ${polarOn ? "on" : "off"})`,
    );
  }
}

// 3. First production deploy. Only when Cloudflare says the Worker doesn't
// exist (code 10007): any other failure (network, login, API outage) must not
// redeploy production from this branch with fresh secrets, which would sign
// everyone out and empty the Polar and Google secrets.
const worker = cf(["workers", "get", app]);
const missing = worker.error?.errors?.some((e) => e.code === 10007);
if (worker.ok) {
  console.log(`✓ Worker ${app} exists, so its secrets are in place; not deploying.`);
} else if (!missing) {
  console.error(
    `Couldn't tell whether the Worker ${app} exists, so not deploying:\n${worker.text.trim()}`,
  );
  process.exit(1);
} else {
  console.log(`Deploying ${app} for the first time…`);
  const dir = mkdtempSync(join(tmpdir(), `${app}-secrets-`));
  const file = join(dir, "secrets.json");
  try {
    writeFileSync(
      file,
      JSON.stringify({
        BETTER_AUTH_SECRET: randomSecret(),
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "",
        POLAR_ACCESS_TOKEN: "",
        POLAR_WEBHOOK_SECRET: "",
        VAPI_PRIVATE_KEY: "",
      }),
      { mode: 0o600 },
    );
    const deployed = cf(["deploy", "--secrets-file", file], { inherit: true });
    if (!deployed.ok) throw new Error("First production deploy failed.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// 4. Wait for the domain
process.stdout.write(`Waiting for https://${domain}/api/health `);
const healthy = await waitForHealth(domain);
console.log(healthy ? " ✓" : " still not answering after 3 minutes; check again later.");

console.log(`
Production: https://${domain}

Next: docs/setup.md, "Before you open it to people". Later versions: npm run deploy.`);
if (!healthy) process.exitCode = 1;
