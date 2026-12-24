import { expect, it } from "vite-plus/test";

import { LINE_PROGRAM } from "@/client/voice/line.ts";

import lock from "../../package-lock.json";

it("loads the program ahead that the installed version of the line asks for", () => {
  const { version } = lock.packages["node_modules/@daily-co/daily-js"];
  expect(LINE_PROGRAM).toContain(`/versioned/${version}/`);
});
