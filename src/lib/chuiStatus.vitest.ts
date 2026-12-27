import { describe, expect, it } from "vitest";
import { getNextActionV2, isCustomerSelfConfirmMode, resolveStatusDisplay, customerStatusLabel } from "@/lib/orderStatusV2";
import { BOARD_COLUMNS, resolveBoardColumnKey, isExceptionStatus } from "@/lib/fulfillmentBoardColumns";
import { FULFILLMENT_MODES } from "@/lib/fulfillmentModes";

const L = "CHUI_LOCKER";

describe("parcel locker statuses", () => {
  it("staff can only move an order up to packed", () => {
    expect(getNextActionV2(L, "IN_PRODUCTION", "IN_PRODUCTION")).toEqual({ nextLegacyStatus: "READY_FOR_DISPATCH", label: "Mark packed" });
    for (const s of FULFILLMENT_MODES.CHUI_LOCKER.statusOrder.slice(FULFILLMENT_MODES.CHUI_LOCKER.statusOrder.indexOf("READY_TO_BOOK"))) {
      expect(getNextActionV2(L, s, "DISPATCHED")).toBeNull();
    }
    expect(getNextActionV2(L, null, "READY_FOR_DISPATCH")).toBeNull();
    expect(isCustomerSelfConfirmMode(L)).toBe(false);
  });

  it("every stage has a label and a board column", () => {
    for (const s of FULFILLMENT_MODES.CHUI_LOCKER.statusOrder) {
      expect(resolveStatusDisplay(L, s)).not.toBeNull();
      if (s !== "PENDING_PAYMENT") expect(resolveBoardColumnKey("CHUI_LOCKER", { statusV2: s })).not.toBeNull();
    }
    expect(BOARD_COLUMNS.CHUI_LOCKER.map((c) => c.label)).toContain("Needs attention");
    expect(isExceptionStatus("CHUI_LOCKER", "COMING_BACK")).toBe(true);
    expect(customerStatusLabel(L, "READY_TO_BOOK")).toBe("Packed");
  });
});
