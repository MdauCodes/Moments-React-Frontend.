import { describe, expect, it } from "vitest";
import { cartWhatsAppMessage } from "./cartMessage";

const item = { productName: "Kraft tub", quantity: 2, size: "", material: "", finish: "", lineTotal: 5400, collectionName: "Carton of 300", collectionQuantity: 300 };

describe("cart message", () => {
  it("shows the pack and line total, and leaves out empty choices", () => {
    const text = cartWhatsAppMessage([item as any], [], 5400);
    expect(text).toContain("1. Kraft tub, Carton of 300 — Qty 2, KSh 5,400");
    expect(text).not.toMatch(/Size|Material|Finish/);
    expect(text).toContain("Subtotal: KSh 5,400 (shipping calculated at checkout)");
  });

  it("says price to confirm instead of 0, and keeps combo totals", () => {
    const combo = { name: "Cafe", result: { totalToPay: 900 }, lines: [{ productName: "Cup", quantity: 2, packQuantity: 50, lineTotal: 900 }] };
    const text = cartWhatsAppMessage(
      [{ ...item, size: "M", material: "Kraft", lineTotal: 0, collectionName: undefined } as any],
      [combo as any],
      900,
    );
    expect(text).toContain("1. Kraft tub — Qty 2, Size M, Material Kraft, price to confirm");
    expect(text).toContain("2. Combo Cafe, total to pay KSh 900\n   Cup, 2 x pack of 50");
    expect(text).not.toContain("KSh 0");
  });
});
