import { fileURLToPath } from "node:url";

import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

import { deployment } from "./scripts/lib/deployment.mjs";
import { devPort, inspectorPort } from "./scripts/lib/dev-port.ts";
import { licenses } from "./scripts/lib/licenses.ts";
import { pageFiles, RENDERED } from "./scripts/lib/page-html.ts";
import { renderPages } from "./scripts/lib/prerender.ts";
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
      generateBundle: {
        // After Vite has put the names of the built files into index.html
        order: "post",
        async handler(_, bundle) {
          const index = bundle["index.html"];
          if (index?.type !== "asset") throw new Error("The build has no index.html");
          const pages = pageFiles(index.source.toString(), ORIGIN, await renderPages(RENDERED));
          index.source = pages.index;
          for (const file of [
            ...pages.files,
            { fileName: "robots.txt", source: robots(ORIGIN) },
            { fileName: "sitemap.xml", source: sitemap(ORIGIN) },
            {
              fileName: "licenses.txt",
              source: licenses(
                Object.values(bundle).flatMap((file) =>
                  file.type === "chunk" ? file.moduleIds : [],
                ),
              ),
            },
          ]) {
            this.emitFile({ type: "asset", ...file });
          }
        },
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
    chunkSizeWarningLimit: 800,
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
