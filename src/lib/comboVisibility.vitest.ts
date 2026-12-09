import { describe, expect, it } from "vitest";
import {
  notSellableLines, productBadge, slotStockFor, statusChangeText, statusRefusedText, stockBadge, visibilityOf, VISIBILITY_CHIP,
  type ComboPriceResult, type PickedProduct,
} from "@/lib/combos";
import type { ComboVisibility, ProductStock, SlotStock } from "@/services/adminComboApi";

const scheduled: ComboVisibility = {
  state: "SCHEDULED", startsAt: "2026-12-10T06:00:00Z", endsAt: null,
  sentence: "On, but customers see it only from Thu 10 Dec, 09:00", reasons: [],
};
const base = { status: "ON" as const, startsAt: null, endsAt: null };
const result = (sellable: boolean) => ({ sellable } as unknown as ComboPriceResult);

describe("stock badge", () => {
  it("in stock, low, out of stock, made to order", () => {
    expect(stockBadge({ stockStatus: "IN_STOCK", stockCount: 500, lowStockThreshold: 10 })).toEqual({ label: "In stock", tone: "ok" });
    expect(stockBadge({ stockStatus: "IN_STOCK", stockCount: 2, lowStockThreshold: 10 })).toEqual({ label: "Low: 2 left", tone: "warn" });
    expect(stockBadge({ stockStatus: "LOW_STOCK", stockCount: 40, lowStockThreshold: 10 })).toEqual({ label: "Low: 40 left", tone: "warn" });
    expect(stockBadge({ stockStatus: "IN_STOCK", stockCount: 0 })).toEqual({ label: "Out of stock", tone: "bad" });
    expect(stockBadge({ stockStatus: "OUT_OF_STOCK", stockCount: 9 })).toEqual({ label: "Out of stock", tone: "bad" });
    expect(stockBadge({ stockStatus: "MADE_TO_ORDER", stockCount: 0 })?.label).toBe("Made to order");
    expect(stockBadge(null)).toBeNull();
    expect(stockBadge({ stockStatus: null })).toBeNull();
  });

  it("prefers the store's stock for the same product and pack", () => {
    const p: PickedProduct = { productId: "a", productName: "Pan", packQuantity: 50, packName: null, stock: { stockStatus: "IN_STOCK", stockCount: 900 } };
    const store: ProductStock = { productId: "a", productName: "Pan", packQuantity: 50, stockStatus: "LOW_STOCK", units: 100, unitsNeeded: 50, wholeCombos: 2, label: "Low: 100 left", enough: true };
    expect(productBadge(p, store)).toEqual({ label: "Low: 100 left", tone: "warn" });
    // another pack: the search's stock
    expect(productBadge(p, { ...store, packQuantity: 1 })).toEqual({ label: "In stock", tone: "ok" });
    expect(productBadge({ ...p, stock: undefined }, null)).toBeNull();
  });

  it("finds the slot by id, else by product and pack", () => {
    const primary: ProductStock = { productId: "a", productName: "Pan", packQuantity: 1, stockStatus: "IN_STOCK", units: 5, unitsNeeded: 1, wholeCombos: 5, label: "Low: 5 left", enough: true };
    const slots: SlotStock[] = [{ itemId: "s1", position: 0, primary, unitsNeeded: 1, wholeCombos: 5, limitNote: null, replacements: [] }];
    expect(slotStockFor(slots, "s1", { productId: "zz", productName: "", packQuantity: 1, packName: null })?.itemId).toBe("s1");
    expect(slotStockFor(slots, undefined, { productId: "a", productName: "", packQuantity: 1, packName: null })?.itemId).toBe("s1");
    expect(slotStockFor(slots, undefined, { productId: "b", productName: "", packQuantity: 1, packName: null })).toBeNull();
    expect(slotStockFor(null, "s1", { productId: "a", productName: "", packQuantity: 1, packName: null })).toBeNull();
  });
});

describe("visibility words", () => {
  it("chips for every state", () => {
    expect(VISIBILITY_CHIP.SCHEDULED.label).toBe("Scheduled");
    expect(VISIBILITY_CHIP.LIVE.tone).toBe("ok");
    expect(VISIBILITY_CHIP.LIVE_NOT_BUYABLE.tone).toBe("bad");
    expect(Object.keys(VISIBILITY_CHIP).sort()).toEqual(["DRAFT", "ENDED", "LIVE", "LIVE_NOT_BUYABLE", "OFF", "SCHEDULED"]);
  });

  it("an older store without visibility gets a guess from the status", () => {
    expect(visibilityOf({ ...base, status: "DRAFT" }).state).toBe("DRAFT");
    expect(visibilityOf({ ...base, status: "OFF" }).state).toBe("OFF");
    expect(visibilityOf({ ...base, visibility: scheduled })).toBe(scheduled);
  });

  it("switching on says when it is not live", () => {
    expect(statusChangeText("ON", { ...base, visibility: scheduled }))
      .toBe("Switched on, but not live: On, but customers see it only from Thu 10 Dec, 09:00.");
    const notBuyable: ComboVisibility = { ...scheduled, state: "LIVE_NOT_BUYABLE", sentence: "Customers can see it but cannot buy it: Pan HD black spoon is out of stock", reasons: ["Pan HD black spoon is out of stock"] };
    expect(statusChangeText("ON", { ...base, visibility: notBuyable })).toContain("cannot buy it: Pan HD black spoon is out of stock");
    const live: ComboVisibility = { ...scheduled, state: "LIVE", sentence: "Live now: customers can see and buy it" };
    expect(statusChangeText("ON", { ...base, visibility: live })).toBe("Switched on. Live now: customers can see and buy it.");
    expect(statusChangeText("OFF", { ...base, status: "OFF" })).toBe("Switched off. Off: customers cannot see it.");
  });

  it("a refusal keeps the store's reasons without repeating itself", () => {
    expect(statusRefusedText("ON", "This combo cannot be switched on: it needs an approved picture made for its current contents."))
      .toBe("Not switched on: it needs an approved picture made for its current contents.");
  });
});

describe("cannot be sold", () => {
  it("names the reasons, one per line", () => {
    expect(notSellableLines({ result: result(true), notSellable: [] }, null)).toEqual([]);
    expect(notSellableLines({ result: result(false), notSellable: ["Pan HD black spoon is out of stock", "Lid has only 3 units, one combo needs 5 units"] }, null))
      .toEqual(["Pan HD black spoon is out of stock", "Lid has only 3 units, one combo needs 5 units"]);
    expect(notSellableLines({ result: result(false) }, { stock: { notBuyable: ["Cup is out of stock"] } })).toEqual(["Cup is out of stock"]);
    expect(notSellableLines({ result: result(false) }, null)).toEqual(["A product in it is out of stock"]);
    expect(notSellableLines(null, null)).toEqual([]);
  });
});
