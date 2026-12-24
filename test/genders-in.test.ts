import { describe, expect, it } from "vite-plus/test";

import { gendersIn } from "@/shared/german/genders-in.ts";

describe("the shapes on a sentence's poster", () => {
  it("are those of its nouns, in order", () => {
    expect(gendersIn("Guten Tag, meine Heizung ist kaputt.")).toEqual(["m", "f"]);
    expect(gendersIn("Das Kind sitzt neben dem Mann.")).toEqual(["n", "m"]);
  });

  it("leave out what we don't know", () => {
    expect(gendersIn("Ich wohne in Quakenbrück.")).toEqual([]);
  });

  it("stop at five", () => {
    expect(gendersIn("Mann Frau Kind Mann Frau Kind Mann")).toHaveLength(5);
  });
});
