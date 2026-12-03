import { describe, expect, it } from "vitest";
import {
  filterBySize,
  groupByKind,
  parseComboPriceConflict,
  swapLine,
  wantsAutoAdd,
  figuresFromResult,
  type ComboCard,
} from "./combos";

function card(over: Partial<ComboCard>): ComboCard {
  return {
    id: over.slug ?? "x", slug: "x", name: "X", kind: "Coffee shop", size: "SMALL", pictureUrl: null,
    startingNormalTotal: 100, price: 90, saving: 10, percent: 10, wholeSetsInStock: 5, version: 1, inStock: true, ...over,
  };
}

describe("groupByKind", () => {
  it("groups by kind, kinds alphabetical, Other last, sizes small to big", () => {
    const groups = groupByKind([
      card({ slug: "a", name: "A", kind: "Restaurant", size: "BIG" }),
      card({ slug: "b", name: "B", kind: null, size: "SMALL" }),
      card({ slug: "c", name: "C", kind: "Bakery", size: "MEDIUM" }),
      card({ slug: "d", name: "D", kind: "Restaurant", size: "SMALL" }),
    ]);
    expect(groups.map((g) => g.kind)).toEqual(["Bakery", "Restaurant", "Other"]);
    expect(groups[1].cards.map((c) => c.slug)).toEqual(["d", "a"]);
  });
  it("is empty for no combos", () => expect(groupByKind([])).toEqual([]));
});

describe("filterBySize", () => {
  const cards = [card({ slug: "a", size: "SMALL" }), card({ slug: "b", size: "BIG" })];
  it("keeps all for ALL", () => expect(filterBySize(cards, "ALL")).toHaveLength(2));
  it("keeps one size", () => expect(filterBySize(cards, "BIG").map((c) => c.slug)).toEqual(["b"]));
});

describe("swapLine", () => {
  const lines = [
    { productId: "p1", pricingTierId: "t1", quantity: 3 },
    { productId: "p2", pricingTierId: null, quantity: 2 },
  ];
  it("changes only the product and pack of that slot, never the quantity", () => {
    const out = swapLine(lines, 1, { productId: "p9", pricingTierId: "t9" });
    expect(out[1]).toEqual({ productId: "p9", pricingTierId: "t9", quantity: 2 });
    expect(out[0]).toBe(lines[0]);
  });
  it("ignores a slot that does not exist", () => expect(swapLine(lines, 5, { productId: "p9", pricingTierId: null })).toBe(lines));
  it("does not change the input", () => {
    swapLine(lines, 0, { productId: "p9", pricingTierId: null });
    expect(lines[0].productId).toBe("p1");
  });
});

describe("wantsAutoAdd", () => {
  it("reads ?add=1", () => {
    expect(wantsAutoAdd("?add=1")).toBe(true);
    expect(wantsAutoAdd("?add=0")).toBe(false);
    expect(wantsAutoAdd("")).toBe(false);
  });
});

describe("parseComboPriceConflict", () => {
  const body = {
    status: 409, code: "COMBO_PRICE_CHANGED", message: "Nothing was charged.",
    comboTotal: 1200, comboTotalShown: 1000,
    groups: [{ groupId: "g1", name: "Cafe starter", result: { totalToPay: 1200 } }],
  };
  it("reads the new figures", () => {
    const c = parseComboPriceConflict(409, body);
    expect(c?.comboTotal).toBe(1200);
    expect(c?.comboTotalShown).toBe(1000);
    expect(c?.groups[0].name).toBe("Cafe starter");
  });
  it("is null for other errors", () => {
    expect(parseComboPriceConflict(400, body)).toBeNull();
    expect(parseComboPriceConflict(409, { code: "COMBO_GROUP_CHANGED" })).toBeNull();
    expect(parseComboPriceConflict(409, null)).toBeNull();
  });
});

describe("figuresFromResult", () => {
  it("passes the server figures through unchanged", () => {
    expect(figuresFromResult({ normalTotal: 500, percent: 12.5, saving: 62.5, totalToPay: 437.5 })).toEqual({
      normalTotal: 500, percent: 12.5, saving: 62.5, total: 437.5,
    });
  });
});
