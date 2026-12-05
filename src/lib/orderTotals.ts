/**
 * The figures at the top of the admin Orders page (owner, 5 Dec 2026: this month only; they used to add up every order
 * since the shop opened, which read as a wrong figure). An order belongs to the month it was placed in, Nairobi time, as
 * in Analytics. `monthStartMs` is the first moment of the month.
 */
export interface OrderForTotals {
  createdAt: string;
  status: string;
  paymentStatus: string;
  total?: number | null;
  isTestOrder?: boolean;
}

export function monthTotals(orders: readonly OrderForTotals[], monthStartMs: number) {
  const placed = orders.filter((o) => new Date(o.createdAt).getTime() >= monthStartMs);
  // Test orders stay in the list with their badge, but they are never money (Analytics leaves them out too).
  const money = placed.filter((o) => !o.isTestOrder);
  const add = (list: readonly OrderForTotals[]) =>
    list.reduce((s, o) => s + Number(o.total ?? 0), 0);
  return {
    orders: placed.length,
    // Only money actually received counts as revenue (owner, 22 Oct 2026).
    revenue: add(money.filter((o) => o.paymentStatus === "PAID")),
    awaitingPayment: add(
      money.filter(
        (o) => o.paymentStatus === "PENDING" && o.status !== "CANCELLED" && o.status !== "REFUNDED",
      ),
    ),
  };
}
