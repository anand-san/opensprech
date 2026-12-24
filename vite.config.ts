import { fileURLToPath } from "node:url";

import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

import { deployment } from "./scripts/lib/deployment.mjs";
import { devPort, inspectorPort } from "./scripts/lib/dev-port.ts";
import { robots, sitemap } from "./scripts/lib/search.mjs";

// src/design-system is san-ui's source, copied from its registry. Leave its
// style alone so `shadcn add --overwrite` updates stay clean diffs.
const vendored = ["src/design-system/**"];

const ORIGIN = `https://${deployment.DOMAIN}`;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Link previews and search engines need full addresses
    {
      name: "origin",
      applyToEnvironment: (environment) => environment.name === "client",
      transformIndexHtml: (html) => html.replaceAll("%ORIGIN%", ORIGIN),
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "robots.txt", source: robots(ORIGIN) });
        this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap(ORIGIN) });
      },
    },
    // Browser tests start with an empty database, so what earlier runs used up
    // (a day's live minutes, for example) can't fail them
    cloudflare(
      process.env.PW_TEST
        ? { inspectorPort: false, persistState: false }
        : { inspectorPort: inspectorPort() },
    ),
  ],
  // A port per folder, so parallel worktrees never share a dev server.
  server: { port: devPort(), strictPort: true },
  // The front page loads about 270 kB, compressed: React, the router, Motion and
  // Better Auth's client. Signed-in pages and PostHog load separately.
  build: {
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      // One import path for everything, but the front page shouldn't load the calendar
      treeshake: {
        moduleSideEffects: [{ test: /src\/design-system\/.*\.tsx?$/, sideEffects: false }],
      },
    },
  },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  fmt: { ignorePatterns: [...vendored, ".cloudflare/**", "dist/**"] },
  lint: {
    ignorePatterns: [...vendored, ".cloudflare/**", "dist/**"],
    options: { typeAware: true, typeCheck: true },
  },
});
