import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: true,
      // Tests run offline: no Cloudflare login, so they work in CI. Code that
      // calls remote-only bindings (Workers AI) is mocked in tests instead.
      remoteBindings: false,
      // Tests never read .dev.vars: every secret they need is set here, and the
      // optional integrations (Google, Polar, PostHog, email) stay off.
      miniflare: {
        bindings: {
          BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters-long",
          POSTHOG_TOKEN: "",
          EMAIL_FROM: "",
          GOOGLE_CLIENT_ID: "",
          GOOGLE_CLIENT_SECRET: "",
          POLAR_ACCESS_TOKEN: "",
          POLAR_WEBHOOK_SECRET: "",
          VAPI_PRIVATE_KEY: "test-key",
          AI_API_KEY: "",
          POLAR_PRODUCTS: { plus: "prod_test_plus", year: "prod_test_year" },
          // Model calls are answered from a script, offline
          AI_MODE: "fake",
        },
      },
    }),
  ],
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname },
  },
  test: {
    // Vitest 5's on-disk module cache doesn't notice new files behind
    // import.meta.glob, so a new migration would be invisible to tests.
    fsModuleCache: false,
  },
});
