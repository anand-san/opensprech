/**
 * Renders the public pages with the app's own components (src/client/prerender.tsx)
 * and prints them as JSON, by path. The build runs this as a process of its own,
 * because what the pages start (timers, above all) would keep the build waiting.
 *
 *   node scripts/prerender.mjs / /say/doctor
 */
import react from "@vitejs/plugin-react";
import { createServer } from "vite";

import { root } from "./lib/project.mjs";

// Only its module loader: it doesn't listen, and doesn't know the Worker
const vite = await createServer({
  root,
  configFile: false,
  appType: "custom",
  logLevel: "error",
  cacheDir: `${root}node_modules/.vite-prerender`,
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: { "@": `${root}src` } },
  plugins: [react()],
});
try {
  const { renderPage } = await vite.ssrLoadModule("/src/client/prerender.tsx");
  const pages = process.argv.slice(2).map((path) => [path, renderPage(path)]);
  await new Promise((done) => {
    process.stdout.write(JSON.stringify(Object.fromEntries(pages)), done);
  });
} finally {
  await vite.close();
}
process.exit();
