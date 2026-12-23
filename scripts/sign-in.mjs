#!/usr/bin/env node
// Signs in to a deployed environment as a test user and prints the session
// cookie, for checking the API with curl or a browser:
//
//   npm run sign-in -- https://<branch>.<DOMAIN> [email]
//   curl -H "cookie: $(npm run -s sign-in -- https://…)" https://…/api/me
//
// The code is read from the Worker's live logs: codes for example.com
// addresses are always logged, never emailed (src/worker/lib/email.ts). The
// email defaults to agent@example.com, so every run signs in as the same test
// user instead of creating a new one (and, with payments on, a Polar customer).
import { spawn } from "node:child_process";

import { deployment } from "./lib/deployment.mjs";
import { httpsJson, root } from "./lib/project.mjs";

const [base, emailArg] = process.argv.slice(2);
if (!base?.startsWith("https://")) {
  console.error("Usage: npm run sign-in -- https://<host> [email]");
  process.exit(1);
}
const email = emailArg ?? "agent@example.com";

// Start the log stream first, so the code isn't missed.
const tail = spawn("npx", ["cf", "observability", "tail", "--worker", deployment.APP_NAME], {
  cwd: root,
  stdio: ["ignore", "pipe", "ignore"],
});
let logs = "";
tail.stdout.on("data", (chunk) => (logs += chunk));
await new Promise((resolve) => setTimeout(resolve, 10_000));

try {
  const sent = await httpsJson(`${base}/api/auth/email-otp/send-verification-otp`, {
    method: "POST",
    body: { email, type: "sign-in" },
  });
  if (sent.status !== 200) throw new Error(`Sending the code failed: ${sent.status} ${sent.text}`);

  const pattern = new RegExp(`To ${email.replace(/[.+]/g, "\\$&")}: (\\d{6}) is your`);
  let code;
  for (let attempt = 0; attempt < 30 && !code; attempt++) {
    code = logs.match(pattern)?.[1];
    if (!code) await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (!code) {
    throw new Error(
      "No code in the logs after 30 seconds. Use an example.com address, or leave EMAIL_FROM empty.",
    );
  }

  const signedIn = await httpsJson(`${base}/api/auth/sign-in/email-otp`, {
    method: "POST",
    body: { email, otp: code },
  });
  if (signedIn.status !== 200)
    throw new Error(`Sign-in failed: ${signedIn.status} ${signedIn.text}`);
  console.error(`Signed in as ${email}.`);
  console.log(signedIn.cookie);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  tail.kill();
}
