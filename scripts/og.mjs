#!/usr/bin/env node
/**
 * Draws public/og.png, the picture that comes with a shared link, from
 * src/client/art/SharePicture.tsx: `npm run og`. Look at the result before you
 * commit it, also at the size chats show it in (400 pixels wide).
 */
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { root } from "./lib/project.mjs";

const PAGE = `<!doctype html><html lang="en"><body style="margin:0"><div id="root"></div>
<script type="module">
  import "/src/client/index.css";
  import { createElement } from "react";
  import { createRoot } from "react-dom/client";
  import { SharePicture } from "/src/client/art/SharePicture.tsx";
  createRoot(document.getElementById("root")).render(createElement(SharePicture));
</script></body></html>`;

const server = await createServer({
  root,
  configFile: false,
  appType: "custom",
  logLevel: "error",
  server: { port: 0 },
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "share-picture",
      configureServer: (vite) => () => {
        vite.middlewares.use(async (request, response, next) => {
          if (request.url !== "/") return next();
          response.setHeader("content-type", "text/html");
          response.end(await vite.transformIndexHtml("/", PAGE));
        });
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByRole("img", { name: "OpenSprech" }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${root}/public/og.png`, animations: "disabled" });
} finally {
  await browser.close();
  await server.close();
}
console.log("Drew public/og.png");
