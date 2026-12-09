import { describe, expect, it } from "vitest";
import { kindFromKeywords } from "./combos";

const kinds = ["Restaurants", "Cafés and Bakeries", "Hotels"];

describe("kindFromKeywords", () => {
  it("matches the first kind containing a keyword, case-insensitively", () => {
    expect(kindFromKeywords(kinds, "bak,cafe")).toBe("Cafés and Bakeries");
    expect(kindFromKeywords(kinds, "HOTEL")).toBe("Hotels");
  });
  it("lets the first word that names a kind win (live kinds, 09 Dec)", () => {
    const live = ["Cafe and juice bar", "Cakes and bakery", "Christmas parties", "Farm and honey producer", "Hotel and catering", "Restaurant and takeaway", "Supermarket and retail shop"];
    expect(kindFromKeywords(live, "shop,supermarket,retail,farm,honey,market")).toBe("Supermarket and retail shop");
    expect(kindFromKeywords(live, "cafe,coffee,juice,bak")).toBe("Cafe and juice bar");
    expect(kindFromKeywords(live, "restaurant,takeaway,food")).toBe("Restaurant and takeaway");
    expect(kindFromKeywords(live, "hotel,catering,event,gift")).toBe("Hotel and catering");
    expect(kindFromKeywords(live, "farm")).toBe("Farm and honey producer");
  });
  it("returns ALL with no match, empty or null param", () => {
    expect(kindFromKeywords(kinds, "farm")).toBe("ALL");
    expect(kindFromKeywords(kinds, "")).toBe("ALL");
    expect(kindFromKeywords(kinds, null)).toBe("ALL");
  });
});
