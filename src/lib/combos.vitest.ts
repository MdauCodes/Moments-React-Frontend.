import { describe, expect, it } from "vitest";
import {
  orderCombos,
  filterBySize,
  groupByKind,
  parseComboPriceConflict,
  swapLine,
  sameLine,
  figuresFromCard,
  cardUnavailableText,
  wantsAutoAdd,
  figuresFromResult,
  addReplacement,
  fromLocalInput,
  toLocalInput,
  packLabel,
  noDiscountText,
  readComboTotalSeen,
  rememberComboTotalSeen,
  type PickedProduct,
  type ComboCard,
  isNewCombo,
  NEW_COMBO_DAYS,
} from "./combos";

function card(over: Partial<ComboCard>): ComboCard {
  return {
    id: over.slug ?? "x", slug: "x", name: "X", kind: "Coffee shop", size: "SMALL", pictureUrl: null,
    startingNormalTotal: 100, price: 90, saving: 10, percent: 10, version: 1, inStock: true, ...over,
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
    { comboItemId: "s1", productId: "p1", packQuantity: 12, quantity: 3 },
    { comboItemId: "s2", productId: "p2", packQuantity: 1, quantity: 2 },
  ];
  it("changes only the product and pack of that slot, never the slot or the quantity", () => {
    const out = swapLine(lines, 1, { productId: "p9", packQuantity: 50 });
    expect(out[1]).toEqual({ comboItemId: "s2", productId: "p9", packQuantity: 50, quantity: 2 });
    expect(out[0]).toBe(lines[0]);
  });
  it("a missing pack means a single unit", () =>
    expect(swapLine(lines, 0, { productId: "p9", packQuantity: null })[0].packQuantity).toBe(1));
  it("ignores a slot that does not exist", () => expect(swapLine(lines, 5, { productId: "p9", packQuantity: 1 })).toBe(lines));
  it("does not change the input", () => {
    swapLine(lines, 0, { productId: "p9", packQuantity: 1 });
    expect(lines[0].productId).toBe("p1");
  });
});

describe("sameLine", () => {
  it("compares product and pack size, no pack = 1", () => {
    expect(sameLine({ productId: "a" }, { productId: "a", packQuantity: 1 })).toBe(true);
    expect(sameLine({ productId: "a", packQuantity: 12 }, { productId: "a", packQuantity: 1 })).toBe(false);
  });
});

describe("unavailable cards", () => {
  it("a card without a price has no figures and says why", () => {
    const c = card({ price: undefined, startingNormalTotal: undefined, unavailableReason: "PACK_NO_LONGER_SOLD", unavailableMessage: "A pack is gone." });
    expect(figuresFromCard(c)).toBeNull();
    expect(cardUnavailableText(c)).toBe("A pack is gone.");
  });
  it("falls back to words from the reason", () => {
    expect(cardUnavailableText({ unavailableReason: "OUT_OF_STOCK", inStock: false })).toMatch(/stock/i);
    expect(cardUnavailableText({ inStock: true })).toBeNull();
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
  const pp = (id: string, pack = 1): PickedProduct => ({ productId: id, productName: id, packQuantity: pack, packName: null });
  it("adds up to five, no more", () => {
    let list: PickedProduct[] = [];
    for (const id of ["a", "b", "c", "d", "e"]) list = addReplacement(pp("main"), list, pp(id)).list;
    expect(list).toHaveLength(5);
    expect(addReplacement(pp("main"), list, pp("f")).error).toMatch(/At most 5/);
  });
  it("refuses a duplicate and the product itself, but allows another pack of the same product", () => {
    const first = addReplacement(pp("main"), [], pp("a", 12)).list;
    expect(addReplacement(pp("main"), first, pp("a", 12)).error).toBeTruthy();
    expect(addReplacement(pp("main", 12), [], pp("main", 12)).error).toBeTruthy();
    expect(addReplacement(pp("main"), first, pp("a", 50)).list).toHaveLength(2);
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

describe("packLabel", () => {
  it("does not repeat a size the pack name already says", () => {
    expect(packLabel("Pack of 50", 50)).toBe("Pack of 50");
    expect(packLabel("Carton", 100)).toBe("Carton (of 100)");
    expect(packLabel(null, 25)).toBe("pack of 25");
    expect(packLabel("Pack of 50", 1)).toBe("single unit");
    expect(packLabel("Pack of 500", 50)).toBe("Pack of 500 (of 50)");
  });
});

describe("combo total seen in the cart", () => {
  it("is kept for checkout and cleared when there are no combos", () => {
    rememberComboTotalSeen(621);
    expect(readComboTotalSeen()).toBe(621);
    rememberComboTotalSeen(null);
    expect(readComboTotalSeen()).toBeNull();
  });
});

describe("noDiscountText", () => {
  it("puts the store's codes in words", () => {
    expect(noDiscountText(null)).toBeNull();
    expect(noDiscountText("ON_OWN_DISCOUNT")).toMatch(/own discount/);
    expect(noDiscountText("NEVER_DISCOUNTED_THIS_COMBO")).toMatch(/never/);
    expect(noDiscountText("SOMETHING_NEW")).toMatch(/no combo discount/);
  });
});

describe("orderCombos", () => {
  it("is empty without combos", () => {
    expect(orderCombos([{ orderComboId: null }, {}])).toEqual([]);
  });
  it("one entry for a combo across several lines", () => {
    expect(orderCombos([{ orderComboId: "a", comboName: "Party" }, { orderComboId: "a", comboName: "Party" }, { orderComboId: null }]))
      .toEqual([{ orderComboId: "a", name: "Party" }]);
  });
  it("two combos in first-seen order", () => {
    expect(orderCombos([{ orderComboId: "b", comboName: "B" }, { orderComboId: "a", comboName: "A" }, { orderComboId: "b", comboName: "B" }]).map((c) => c.orderComboId)).toEqual(["b", "a"]);
  });
  it("falls back to Combo when the name is missing", () => {
    expect(orderCombos([{ orderComboId: "a", comboName: null }])[0].name).toBe("Combo");
  });
});

describe("isNewCombo", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const DAY = 86_400_000;
  it("is new inside 14 days", () => expect(isNewCombo(ago(3 * DAY), now)).toBe(true));
  it("is new exactly at the 14 day edge", () => expect(isNewCombo(ago(NEW_COMBO_DAYS * DAY), now)).toBe(true));
  it("is not new just past the edge", () => expect(isNewCombo(ago(NEW_COMBO_DAYS * DAY + 1), now)).toBe(false));
  it("is not new when older", () => expect(isNewCombo(ago(60 * DAY), now)).toBe(false));
  it("is not new when the date is missing or bad", () => {
    expect(isNewCombo(undefined, now)).toBe(false);
    expect(isNewCombo(null, now)).toBe(false);
    expect(isNewCombo("nonsense", now)).toBe(false);
  });
  it("is not new when it starts in the future", () => expect(isNewCombo(ago(-DAY), now)).toBe(false));
});
