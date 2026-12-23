import { fileURLToPath } from "node:url";

import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

import { deployment } from "./scripts/lib/deployment.mjs";
import { devPort, inspectorPort } from "./scripts/lib/dev-port.ts";

// src/design-system is san-ui's source, copied from its registry. Leave its
// style alone so `shadcn add --overwrite` updates stay clean diffs.
const vendored = ["src/design-system/**"];

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Link previews need the image's full address
    {
      name: "origin",
      transformIndexHtml: (html) => html.replaceAll("%ORIGIN%", `https://${deployment.DOMAIN}`),
    },
    cloudflare({ inspectorPort: process.env.PW_TEST ? false : inspectorPort() }),
  ],
  // A port per folder, so parallel worktrees never share a dev server.
  server: { port: devPort(), strictPort: true },
  // The landing bundle (React, Radix, Motion, Better Auth's client) is about
  // 600 kB, 190 kB gzipped. Signed-in pages and PostHog load separately.
  build: { chunkSizeWarningLimit: 700 },
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  fmt: { ignorePatterns: [...vendored, ".cloudflare/**", "dist/**"] },
  lint: {
    ignorePatterns: [...vendored, ".cloudflare/**", "dist/**"],
    options: { typeAware: true, typeCheck: true },
  },
});
