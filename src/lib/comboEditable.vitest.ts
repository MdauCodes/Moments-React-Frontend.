import { describe, expect, it } from "vitest";
import {
  addMoreText, addableChoices, cartParam, comboShareUrl, matchesSearch, mergeLines, quickAddChips, stepProblems, whatsappShareUrl, wholeShillings,
  type ItemChoice,
} from "@/lib/combos";

const choice = (productId: string, unitPrice: number, over: Partial<ItemChoice> = {}): ItemChoice => ({
  productId, packQuantity: 1, name: productId.toUpperCase(), unitPrice, pictureUrl: null, sellable: true, comboItemId: "i1", primary: true, startQuantity: 1, ...over,
});

describe("lowest value helpers", () => {
  it("rounds the amount to add up to a whole shilling and says it in plain words", () => {
    expect(wholeShillings(649.2)).toBe(650);
    expect(wholeShillings(650)).toBe(650);
    expect(addMoreText(649.2)).toBe("Add KES 650 more to keep your combo");
  });

  it("merges lines with the same product, pack and combo item only", () => {
    const m = mergeLines([
      { comboItemId: "i1", productId: "a", packQuantity: 1, quantity: 2 },
      { comboItemId: "i1", productId: "a", packQuantity: 1, quantity: 3 },
      { comboItemId: "i2", productId: "a", packQuantity: 1, quantity: 1 },
      { comboItemId: "i1", productId: "a", packQuantity: 50, quantity: 1 },
    ]);
    expect(m.map((l) => l.quantity)).toEqual([5, 1, 1]);
  });

  it("quick add chips: removed first, packs needed to close the gap, at most 3", () => {
    const list = [choice("a", 100), choice("b", 50), choice("c", 30), choice("d", 20)];
    const chips = quickAddChips(list, new Set(["i1|b|1"]), 120);
    expect(chips).toHaveLength(3);
    expect(chips[0].choice.productId).toBe("b");
    expect(chips.map((c) => c.quantity)).toEqual([3, 2, 4]);
    expect(chips[0].text).toBe("+ B x3, KES 150");
    expect(quickAddChips(list, new Set(), 0)).toEqual([]);
  });

  it("does not offer a choice that is already a line", () => {
    const left = addableChoices([choice("a", 1), choice("b", 1)], [{ comboItemId: "i1", productId: "a", packQuantity: 1, quantity: 1 }]);
    expect(left.map((c) => c.productId)).toEqual(["b"]);
  });

  it("searches name, description and kind", () => {
    const c = { name: "Cafe Opening Combo", kind: "Cafe", description: "For new coffee shops", tagline: null, headline: null };
    expect(matchesSearch(c, "")).toBe(true);
    expect(matchesSearch(c, "coffee")).toBe(true);
    expect(matchesSearch(c, "  CAFE  opening")).toBe(true);
    expect(matchesSearch(c, "bakery")).toBe(false);
  });

  it("builds the share links and reads ?cart=", () => {
    expect(comboShareUrl("https://momentspackaging.com/", "feast")).toBe("https://momentspackaging.com/combos/feast");
    expect(whatsappShareUrl("Feast", "https://x.com/combos/feast")).toBe("https://wa.me/?text=Feast%20https%3A%2F%2Fx.com%2Fcombos%2Ffeast");
    expect(cartParam("?cart=g1")).toBe("g1");
    expect(cartParam("")).toBeNull();
  });

  it("an editable combo needs a lowest value above 0 on the offer step", () => {
    const base = { name: "n", headline: "", tagline: "", badgeText: "", itemCount: 2, percentOff: "10", largestPercent: 20, startsAt: "", endsAt: "" };
    expect(stepProblems("offer", { ...base, editable: true, minValue: "" })).toContain("Set a lowest combo value above 0.");
    expect(stepProblems("offer", { ...base, editable: true, minValue: "10000" })).toEqual([]);
    expect(stepProblems("offer", { ...base, editable: false, minValue: "" })).toEqual([]);
  });
});
