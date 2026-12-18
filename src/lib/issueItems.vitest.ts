import { describe, expect, it } from "vitest";
import { claimableOf, creditCap, pickableItems, reasonNeedsItems, storeSupportsItems, validateCredit, validatePicks } from "@/lib/issueItems";

const items = [
  { id: "a", productName: "Cup", size: "12oz", quantity: 5, claimable: 3 },
  { id: "b", productName: "Lid", size: "", quantity: 2, claimable: 0 },
];

describe("issue item picks", () => {
  it("needs items only for item reasons", () => {
    for (const r of ["MISSING_ITEM", "WRONG_ITEM", "DAMAGED", "QUALITY"]) expect(reasonNeedsItems(r)).toBe(true);
    for (const r of ["LATE", "NOT_RECEIVED", "OTHER", "PAYMENT", "DELIVERY_RIDER"]) expect(reasonNeedsItems(r)).toBe(false);
  });
  it("requires at least one item", () => {
    expect(validatePicks([], items)).toMatch(/at least one/);
  });
  it("accepts a quantity from 1 to claimable", () => {
    expect(validatePicks([{ orderItemId: "a", quantity: 1 }], items)).toBeNull();
    expect(validatePicks([{ orderItemId: "a", quantity: 3 }], items)).toBeNull();
  });
  it("rejects too many, zero, nothing left, duplicates and unknown items", () => {
    expect(validatePicks([{ orderItemId: "a", quantity: 4 }], items)).toMatch(/up to 3/);
    expect(validatePicks([{ orderItemId: "a", quantity: 0 }], items)).toMatch(/at least 1/);
    expect(validatePicks([{ orderItemId: "b", quantity: 1 }], items)).toMatch(/up to 0/);
    expect(validatePicks([{ orderItemId: "a", quantity: 1 }, { orderItemId: "a", quantity: 1 }], items)).toMatch(/twice/);
    expect(validatePicks([{ orderItemId: "zzz", quantity: 1 }], items)).toMatch(/not on this order/);
  });
  it("hides items with nothing left and copes with an older store", () => {
    expect(pickableItems(items).map((i) => i.id)).toEqual(["a"]);
    expect(claimableOf({ productName: "x", quantity: 4 })).toBe(4);
    expect(storeSupportsItems([{ productName: "x", quantity: 4 }])).toBe(false);
    expect(storeSupportsItems(items)).toBe(true);
  });
});

describe("store credit cap", () => {
  it("is what the customer paid for the picked quantity", () => {
    expect(creditCap(250.5, 3)).toBe(751.5);
  });
  it("allows up to the cap and below", () => {
    expect(validateCredit(751.5, 250.5, 3)).toBeNull();
    expect(validateCredit(100, 250.5, 3)).toBeNull();
  });
  it("refuses above the cap, zero and negative", () => {
    expect(validateCredit(751.51, 250.5, 3)).toMatch(/cannot be more than/);
    expect(validateCredit(0, 250.5, 3)).toMatch(/more than 0/);
    expect(validateCredit(-5, 250.5, 3)).toMatch(/more than 0/);
    expect(validateCredit(Number.NaN, 250.5, 3)).toMatch(/more than 0/);
  });
});
