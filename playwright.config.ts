/**
 * End-to-end checks in a real browser: `npm run e2e`.
 *
 * Locally it starts the dev server on this folder's port (or reuses this
 * folder's running one), signs in through the dev-only code endpoint, and
 * saves screenshots to test-results/e2e/screens/. Every test runs at phone
 * width. A computer's screen, light and dark, only gets the main ways through
 * the app, tagged @look, and what only a computer has, tagged @desktop.
 * With E2E_URL set (a Preview or production), it checks the public pages, and
 * the signed-in ones too when E2E_COOKIE holds a session from `npm run sign-in`.
 */
import { Resolver } from "node:dns/promises";

import { defineConfig, devices } from "@playwright/test";

import { devPort } from "./scripts/lib/dev-port.ts";

const url = process.env.E2E_URL;
const local = `http://localhost:${devPort()}`;

/**
 * Points the browser at the deployed host's address from 1.1.1.1. Right after
 * a deploy, macOS may still have "no such host" cached for a new hostname.
 */
async function resolveThroughCloudflare(target: string | undefined): Promise<string[]> {
  if (!target) return [];
  const { hostname } = new URL(target);
  const resolver = new Resolver();
  resolver.setServers(["1.1.1.1", "1.0.0.1"]);
  const [address] = await resolver.resolve4(hostname);
  return address ? [`--host-resolver-rules=MAP ${hostname} ${address}`] : [];
}

export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.ts",
  outputDir: "test-results/e2e/output",
  reporter: [["list"]],
  workers: 1,
  use: {
    baseURL: url ?? local,
    trace: "retain-on-failure",
    launchOptions: {
      args: [
        ...(await resolveThroughCloudflare(url)),
        // A microphone that beeps, and nobody to ask for it
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
    // Cloudflare's Browser Integrity Check blocks some default library agents.
    userAgent: `${devices["Desktop Chrome"].userAgent} e2e`,
  },
  projects: [
    {
      name: "light",
      grep: /@look|@desktop/,
      use: { ...devices["Desktop Chrome"], colorScheme: "light" },
    },
    {
      name: "dark",
      grep: /@look/,
      use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
    },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: url
    ? undefined
    : {
        // Vite itself, not `npm run dev`: started through npm and `cf dev`, the
        // server outlived the run and Playwright never exited.
        command: "npx vp dev",
        env: { PW_TEST: "1" },
        url: `${local}/api/health`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
