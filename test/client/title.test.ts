import { expect, it } from "vite-plus/test";

import { FRONT, titleOf } from "@/client/lib/title.ts";

import index from "../../index.html?raw";

it("names the page, not only the app", () => {
  expect(titleOf("/")).toBe(FRONT);
  expect(titleOf("/app")).toBe("Today · OpenSprech");
  expect(titleOf("/app/talk/1/sheet")).toBe("Review · OpenSprech");
  expect(titleOf("/talk/1")).toBe("Conversation · OpenSprech");
  // The same as in the page's HTML, so it doesn't change once the app has loaded
  expect(titleOf("/say/heating")).toBe(
    "Heating broken: calling the landlord in German · OpenSprech",
  );
  // Search results cut longer ones off
  expect(titleOf("/say/doctor")).toBe("Doctor's appointment in German: what to say on the phone");
  expect(titleOf("/application")).toBe(FRONT);
});

it("knows the front page's title from index.html", () => {
  expect(index).toContain(`<title>${FRONT}</title>`);
});
