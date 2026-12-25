/**
 * The licence texts of everything from npm that ends up in the browser. MIT,
 * BSD, Apache and OFL all want theirs to travel along, and minifying drops them.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Styles and fonts don't show up among a build's modules. */
const STYLES = ["@sandilya/ui", "tailwindcss", "@fontsource-variable/jost"];

interface Package {
  name: string;
  version: string;
  license?: string;
  author?: string | { name?: string };
  repository?: string | { url?: string };
}

/** The folder of the package a file belongs to: the last node_modules counts. */
function packageOf(file: string): string | undefined {
  return /^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file.replaceAll("\\", "/"))?.[1];
}

export function licenses(modules: Iterable<string>, root = "node_modules"): string {
  const folders = new Set(STYLES.map((name) => join(root, name)));
  for (const file of modules) {
    const folder = packageOf(file);
    if (folder && existsSync(join(folder, "package.json"))) folders.add(folder);
  }
  const texts = new Map<string, string>();
  for (const folder of folders) {
    const about = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as Package;
    const files = readdirSync(folder).filter((file) => /^(licen[cs]e|notice|copying)/i.test(file));
    const author = typeof about.author === "string" ? about.author : about.author?.name;
    const source = typeof about.repository === "string" ? about.repository : about.repository?.url;
    // Polar's plugin doesn't name one in its package, only where its source is
    const license = about.license ?? (about.name.startsWith("@polar-sh/") ? "Apache-2.0" : "?");
    const text = files.length
      ? files.map((file) => readFileSync(join(folder, file), "utf8").trim()).join("\n\n")
      : [author && `Copyright ${author}`, source, `https://spdx.org/licenses/${license}.html`]
          .filter(Boolean)
          .join("\n");
    texts.set(
      `${about.name} ${about.version}`,
      [`${about.name} ${about.version} (${license})`, text].join("\n\n"),
    );
  }
  const list = [...texts].sort(([a], [b]) => a.localeCompare(b)).map(([, text]) => text);
  return [
    "OpenSprech is made with the work of many others. These are the licences of what runs in your browser.",
    ...list,
  ].join(`\n\n${"-".repeat(72)}\n\n`);
}
