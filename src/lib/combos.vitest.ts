import { describe, expect, it } from "vitest";
import {
  filterBySize,
  groupByKind,
  parseComboPriceConflict,
  swapLine,
  wantsAutoAdd,
  figuresFromResult,
  addReplacement,
  fromLocalInput,
  toLocalInput,
  type PickedProduct,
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

describe("addReplacement", () => {
  const pp = (id: string, tier: string | null = null): PickedProduct => ({ productId: id, productName: id, pricingTierId: tier, packName: null });
  it("adds up to five, no more", () => {
    let list: PickedProduct[] = [];
    for (const id of ["a", "b", "c", "d", "e"]) list = addReplacement(pp("main"), list, pp(id)).list;
    expect(list).toHaveLength(5);
    expect(addReplacement(pp("main"), list, pp("f")).error).toMatch(/At most 5/);
  });
  it("refuses a duplicate and the product itself, but allows another pack of the same product", () => {
    const first = addReplacement(pp("main"), [], pp("a", "t1")).list;
    expect(addReplacement(pp("main"), first, pp("a", "t1")).error).toBeTruthy();
    expect(addReplacement(pp("main", "t1"), [], pp("main", "t1")).error).toBeTruthy();
    expect(addReplacement(pp("main"), first, pp("a", "t2")).list).toHaveLength(2);
  });
});

describe("local date inputs", () => {
  it("round-trips an instant", () => {
    const iso = "2026-12-05T08:30:00.000Z";
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
  });
  it("treats blank and junk as none", () => {
    expect(toLocalInput(null)).toBe("");
    expect(toLocalInput("nope")).toBe("");
    expect(fromLocalInput("")).toBeNull();
  });
});
