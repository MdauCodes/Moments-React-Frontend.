// Lets a shopper leave checkout and come back to the same place.
//
// Two separate records, on purpose:
// - The order waiting for payment (ids, checkout key and amount only, no personal details) lives in localStorage
//   for a day, so any tab of this browser finds it. While it exists the shop must not build a second store cart
//   from the browser copy, or a second order could be placed for the same goods.
// - The half filled form (contact, address, delivery choice, payer) holds personal details, so it lives in
//   sessionStorage: it survives leaving and coming back in the same tab, and is gone when the tab is closed.
//   Never the rewards pass or anything secret.

export interface PendingCheckout {
  orderId: string;
  orderRef: string;
  checkoutKey: string;
  total: number;
  /** The delivery choice (a type, not an address): the payment screen needs it to send the prompt again. */
  fulfillment?: string;
  /** Who placed it: the account id, or "guest". Another sign-in on this browser must not see or pay it. */
  owner?: string;
  savedAt: number;
}

export interface CheckoutDraft {
  step?: string;
  detailsConfirmed?: boolean;
  name?: string;
  email?: string;
  phone?: string;
  payerEdited?: boolean;
  tumabodaPhone?: string;
  city?: string;
  county?: string;
  address?: string;
  postalCode?: string;
  addressText?: string;
  resolvedAddress?: unknown;
  fulfillment?: string | null;
  courierType?: string;
  courierServiceName?: string;
  courierStageOrOffice?: string;
  collectorName?: string;
  savedAt?: number;
}

const PENDING_KEY = "mpk_pending_checkout_v1";
const DRAFT_KEY = "mpk_checkout_draft_v1";
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
export const DRAFT_TTL_MS = 6 * 60 * 60 * 1000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function local(): Store | null {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}
function session(): Store | null {
  try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; }
}

export function savePendingCheckout(p: Omit<PendingCheckout, "savedAt">, store: Store | null = local(), now = Date.now()) {
  if (!store || !p.orderId || !p.orderRef || !p.checkoutKey) return;
  try { store.setItem(PENDING_KEY, JSON.stringify({ ...p, savedAt: now })); } catch { /* storage full or blocked */ }
}

export function readPendingCheckout(store: Store | null = local(), now = Date.now()): PendingCheckout | null {
  if (!store) return null;
  try {
    const raw = store.getItem(PENDING_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PendingCheckout>;
    const ok = typeof p.orderId === "string" && typeof p.orderRef === "string" && typeof p.checkoutKey === "string"
      && Number.isFinite(p.total) && Number.isFinite(p.savedAt) && now - (p.savedAt as number) < PENDING_TTL_MS;
    if (!ok) { store.removeItem(PENDING_KEY); return null; }
    return p as PendingCheckout;
  } catch {
    try { store.removeItem(PENDING_KEY); } catch { /* ignore */ }
    return null;
  }
}

/** The waiting order this shopper may see. A guest's order stays visible after signing in on the same browser (the store
 *  matches a guest cart by its session, which survives sign-in). An account's order is hidden from anyone else, but
 *  never deleted here: deleting it would let the browser copy of the cart be checked out a second time. */
export function pendingCheckoutFor(owner: string, store: Store | null = local(), now = Date.now()): PendingCheckout | null {
  const p = readPendingCheckout(store, now);
  if (p && p.owner !== undefined && p.owner !== "guest" && p.owner !== owner) return null;
  return p;
}

export function ownerOf(user: { id?: string | number } | null | undefined): string {
  return user?.id != null ? String(user.id) : "guest";
}

export function clearPendingCheckout(store: Store | null = local()) {
  try { store?.removeItem(PENDING_KEY); } catch { /* ignore */ }
}

export function saveCheckoutDraft(d: CheckoutDraft, store: Store | null = session(), now = Date.now()) {
  if (!store) return;
  try { store.setItem(DRAFT_KEY, JSON.stringify({ ...d, savedAt: now })); } catch { /* ignore */ }
}

export function readCheckoutDraft(store: Store | null = session(), now = Date.now()): CheckoutDraft | null {
  if (!store) return null;
  try {
    const raw = store.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as CheckoutDraft;
    if (!d || typeof d !== "object" || !Number.isFinite(d.savedAt) || now - (d.savedAt as number) >= DRAFT_TTL_MS) {
      store.removeItem(DRAFT_KEY);
      return null;
    }
    return d;
  } catch {
    try { store.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    return null;
  }
}

export function clearCheckoutDraft(store: Store | null = session()) {
  try { store?.removeItem(DRAFT_KEY); } catch { /* ignore */ }
}

/** What the page does with a waiting order, from the store's payment status for it. */
export type ResumeAction = "confirmed" | "closedPaid" | "closed" | "waiting" | "retry" | "unknown";

export function resumeActionFor(status: { status: string; noAttempt?: boolean; orderClosed?: boolean }): ResumeAction {
  if (status.status === "SUCCESS") return "confirmed";
  if (status.status === "CLOSED_ORDER_PAID") return "closedPaid";
  // Cancelled (for example by staff) while the M-Pesa prompt may still be paid: wait for its answer, never offer a
  // fresh cart yet, or the shopper could pay twice.
  if (status.orderClosed && status.status === "PROCESSING" && !status.noAttempt) return "waiting";
  // Cancelled before it was paid: nothing to pay, the cart can be edited again.
  if (status.orderClosed) return "closed";
  if (status.status === "FAILED" || status.noAttempt) return "retry";
  if (status.status === "PROCESSING") return "waiting";
  return "unknown";
}
