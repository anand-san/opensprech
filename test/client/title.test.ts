import { expect, it } from "vite-plus/test";

import { FRONT, titleOf } from "@/client/lib/title.ts";

import index from "../../index.html?raw";

it("names the page, not only the app", () => {
  expect(titleOf("/")).toBe(FRONT);
  expect(titleOf("/app")).toBe("Today · OpenSprech");
  expect(titleOf("/app/talk/1/sheet")).toBe("Review · OpenSprech");
  expect(titleOf("/talk/1")).toBe("Conversation · OpenSprech");
  expect(titleOf("/say/doctor")).toBe("Calling the doctor · OpenSprech");
  expect(titleOf("/application")).toBe(FRONT);
});

it("knows the front page's title from index.html", () => {
  expect(index).toContain(`<title>${FRONT}</title>`);
});
