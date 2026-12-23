import { expect, it } from "vite-plus/test";

import { titleOf } from "@/client/lib/title.ts";

it("names the page, not only the app", () => {
  expect(titleOf("/", "Front")).toBe("Front");
  expect(titleOf("/app", "Front")).toBe("Today · Moin");
  expect(titleOf("/app/talk/1/sheet", "Front")).toBe("Review · Moin");
  expect(titleOf("/talk/1", "Front")).toBe("Conversation · Moin");
  expect(titleOf("/application", "Front")).toBe("Front");
});
