/** Shared bits for "complaints and returns by item" and resolution receipts. Every new field the
 *  store sends is optional here, so the site still works against an older store API. */

export type IssueOutcome = "REPLACE" | "STORE_CREDIT" | "NO_ACTION";

export const OUTCOME_LABEL: Record<IssueOutcome, string> = {
  REPLACE: "Replacement",
  STORE_CREDIT: "Store credit",
  NO_ACTION: "No action",
};

/** One item a customer picked on a complaint or return request (customer view). */
export type IssueItemView = {
  orderItemId: string;
  name: string;
  size?: string | null;
  quantity: number;
  outcome?: IssueOutcome | null;
  creditAmount?: number | null;
};

export type ResolutionReceiptSummary = {
  id: string;
  number: string;
  createdAt: string;
  creditTotal: number;
  creditCode?: string | null;
  creditExpiresAt?: string | null;
  /** What is left on the credit code now (it keeps a balance until used up or expired). */
  creditBalance?: number | null;
};

export type IssuePick = { orderItemId: string; quantity: number };

/** What the picker needs to know about an order line. */
export type PickableItem = {
  id?: string;
  productName: string;
  size?: string;
  quantity: number;
  claimable?: number;
};

/** Reasons that must name the items they are about. */
export const ITEM_REASONS: readonly string[] = ["MISSING_ITEM", "WRONG_ITEM", "DAMAGED", "QUALITY"];

export function reasonNeedsItems(reason: string): boolean {
  return ITEM_REASONS.includes(reason);
}

/** How many of this line can still be claimed. Falls back to what was bought when the store does
 *  not send `claimable`. */
export function claimableOf(item: PickableItem): number {
  const n = item.claimable ?? item.quantity;
  return Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
}

/** Lines the customer can pick: they have an id from the store and something still claimable. */
export function pickableItems<T extends PickableItem>(items: readonly T[] | undefined): T[] {
  return (items ?? []).filter((it) => !!it.id && claimableOf(it) > 0);
}

/** True when the store sent item ids at all. If not (older store), the picker is skipped. */
export function storeSupportsItems(items: readonly PickableItem[] | undefined): boolean {
  return (items ?? []).some((it) => !!it.id);
}

/** Returns a plain message when the picks are not acceptable, or null when they are. */
export function validatePicks(picks: readonly IssuePick[], items: readonly PickableItem[] | undefined): string | null {
  if (picks.length === 0) return "Please tick at least one item.";
  const seen = new Set<string>();
  for (const p of picks) {
    if (seen.has(p.orderItemId)) return "An item is listed twice.";
    seen.add(p.orderItemId);
    const line = (items ?? []).find((it) => it.id === p.orderItemId);
    if (!line) return "One of the items is not on this order.";
    const max = claimableOf(line);
    if (!Number.isInteger(p.quantity) || p.quantity < 1) return "Each item needs a quantity of at least 1.";
    if (p.quantity > max) return `You can only report up to ${max} of ${line.productName}.`;
  }
  return null;
}

/** The most store credit staff can give for a picked line: what the customer paid for it. */
export function creditCap(unitPaid: number, quantity: number): number {
  return Math.round(unitPaid * quantity * 100) / 100;
}

/** Returns a plain message when a credit amount is not acceptable, or null when it is. */
export function validateCredit(amount: number, unitPaid: number, quantity: number): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return "Credit must be more than 0.";
  const cap = creditCap(unitPaid, quantity);
  if (amount > cap + 0.0001) return `Credit cannot be more than ${cap}, what the customer paid.`;
  return null;
}

export type ResolveLine = { issueItemId: string; outcome: IssueOutcome; creditAmount?: number };

/** Staff-side view of an item on a complaint or return request. */
export type AdminIssueItem = {
  id: string;
  orderItemId: string;
  name: string;
  size?: string | null;
  quantityBought: number;
  quantity: number;
  unitPaid: number;
  outcome?: IssueOutcome | null;
  creditAmount?: number | null;
};

export type AdminResolutionReceipt = {
  id: string;
  number: string;
  creditTotal: number;
  creditCode?: string | null;
  creditExpiresAt?: string | null;
  /** What is left on the credit code now (it keeps a balance until used up or expired). */
  creditBalance?: number | null;
  createdAt: string;
};

/** Shown when checkout finds the credit code holds less than the cart was priced with. */
export const STORE_CREDIT_CHANGED = "Your store credit balance changed. Check the amount and try again.";

export const kes = (n: number) => `KES ${Math.round(n).toLocaleString("en-KE")}`;

/** The store's promo answer for a credit code carries creditBalance and/or creditLeftAfter.
 *  Returns "Store credit: KES X used, KES Y left after this order", or null for an ordinary promo code. */
export function storeCreditLine(answer: { discountAmount?: unknown; creditBalance?: unknown; creditLeftAfter?: unknown } | null | undefined): string | null {
  if (!answer) return null;
  const balance = answer.creditBalance == null ? NaN : Number(answer.creditBalance);
  const leftRaw = answer.creditLeftAfter == null ? NaN : Number(answer.creditLeftAfter);
  if (!Number.isFinite(balance) && !Number.isFinite(leftRaw)) return null;
  const used = Math.max(0, Number(answer.discountAmount ?? 0) || 0);
  const left = Number.isFinite(leftRaw) ? leftRaw : Math.max(0, balance - used);
  return `Store credit: ${kes(used)} used, ${kes(Math.max(0, left))} left after this order`;
}

/** True when a checkout refusal is the store saying the credit balance moved since it was previewed. */
export function isStoreCreditChanged(message: string | null | undefined): boolean {
  return !!message && /store credit balance changed/i.test(message);
}
