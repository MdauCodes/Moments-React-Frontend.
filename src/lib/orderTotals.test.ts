import assert from "node:assert/strict";
import { test } from "node:test";
import { monthTotals } from "./orderTotals.ts";

// 1 December 2026, 00:00 in Nairobi.
const DEC = Date.parse("2026-12-01T00:00:00+03:00");
const order = (createdAt: string, total: number, extra = {}) => ({
  createdAt,
  total,
  status: "DELIVERED",
  paymentStatus: "PAID",
  ...extra,
});

test("counts only orders placed this month, by Nairobi time", () => {
  const t = monthTotals(
    [
      order("2026-11-30T23:59:59+03:00", 500),
      order("2026-11-30T21:00:00Z", 100), // midnight in Nairobi: December
      order("2026-12-04T10:00:00Z", 40),
    ],
    DEC,
  );
  assert.deepEqual(t, { orders: 2, revenue: 140, awaitingPayment: 0 });
});

test("revenue is paid money only; unpaid is apart; cancelled, failed and refunded are in neither", () => {
  const at = "2026-12-02T09:00:00Z";
  const t = monthTotals(
    [
      order(at, 1000),
      order(at, 200, { paymentStatus: "PENDING", status: "PENDING_PAYMENT" }),
      order(at, 300, { paymentStatus: "PENDING", status: "CANCELLED" }),
      order(at, 400, { paymentStatus: "FAILED", status: "PENDING_PAYMENT" }),
      order(at, 500, { paymentStatus: "REFUNDED", status: "REFUNDED" }),
    ],
    DEC,
  );
  assert.deepEqual(t, { orders: 5, revenue: 1000, awaitingPayment: 200 });
});

test("test orders are never money", () => {
  const t = monthTotals([order("2026-12-02T09:00:00Z", 900, { isTestOrder: true })], DEC);
  assert.deepEqual(t, { orders: 1, revenue: 0, awaitingPayment: 0 });
});
