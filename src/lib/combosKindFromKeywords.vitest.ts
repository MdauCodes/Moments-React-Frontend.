import { describe, expect, it } from "vitest";
import { kindFromKeywords } from "./combos";

const kinds = ["Restaurants", "Cafés and Bakeries", "Hotels"];

describe("kindFromKeywords", () => {
  it("matches the first kind containing a keyword, case-insensitively", () => {
    expect(kindFromKeywords(kinds, "bak,cafe")).toBe("Cafés and Bakeries");
    expect(kindFromKeywords(kinds, "HOTEL")).toBe("Hotels");
  });
  it("returns ALL with no match, empty or null param", () => {
    expect(kindFromKeywords(kinds, "farm")).toBe("ALL");
    expect(kindFromKeywords(kinds, "")).toBe("ALL");
    expect(kindFromKeywords(kinds, null)).toBe("ALL");
  });
});
