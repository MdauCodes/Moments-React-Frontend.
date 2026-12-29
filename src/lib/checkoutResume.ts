// Lets a shopper leave checkout and come back to the same place.
//
// Two separate records, on purpose:
// - Orders waiting for payment (ids, checkout key, amount and owner only, no personal details) live in localStorage,
//   one entry per order, so any tab of this browser finds them and one order never pushes another out. An entry is
//   removed when the store says that order is settled, never on a short timer: the store may still be waiting for
//   M-Pesa (see PaymentService.UNANSWERED_AFTER, 25 hours). PENDING_MAX_AGE_MS only collects leftovers.
// - The half filled form (contact, address, delivery choice, payer) holds personal details, so it lives in
//   sessionStorage (this tab only, gone when the tab closes) and records who typed it. It is shown only to that same
//   owner. Never the rewards pass or anything secret.
//
// Owners: a signed-in shopper is their account id; a guest is "guest:" plus this browser's cart session id.
// - A waiting order is shown only to its exact owner. The guest session id is browser wide and outlives sign-out, so a
//   guest's order is never shown to an account that signs in later (a shared computer); it stays for that guest session.
// - A form draft (this tab only, 6 hours) may follow the same guest session into a sign-in; an account's never reaches
//   anyone else.

export interface PendingCheckout {
  orderId: string;
  orderRef: string;
  checkoutKey: string;
  total: number;
  /** The delivery choice (a type, not an address): the payment screen needs it to send the prompt again. */
  fulfillment?: string;
  /** CHUI_LOCKER only: the chosen locker. */
  lockerCode?: string;
  /** Who placed it (see Owners above). */
  owner?: string;
  savedAt: number;
}

export interface CheckoutDraft {
  owner?: string;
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
  lockerCode?: string;
  savedAt?: number;
}

/** Who is looking: their own owner id, and the guest owner of this browser session (for a guest's earlier records). */
export interface Viewer {
  owner: string;
  guest: string;
}

const PENDING_KEY = "mpk_pending_checkouts_v2";
const OLD_PENDING_KEY = "mpk_pending_checkout_v1";
const DRAFT_KEY = "mpk_checkout_draft_v2";
const OLD_DRAFT_KEY = "mpk_checkout_draft_v1";
/** Leftover collection only: far past every store window. Settled orders are removed long before. */
export const PENDING_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const DRAFT_TTL_MS = 6 * 60 * 60 * 1000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function local(): Store | null {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}
function session(): Store | null {
  try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; }
}

export function viewerOf(user: { id?: string | number } | null | undefined, sessionId: string): Viewer {
  const guest = "guest:" + (sessionId || "none");
  return { owner: user?.id != null ? String(user.id) : guest, guest };
}

/** Same owner, or a guest record of this same browser session (it follows the guest into a sign-in). */
export function visibleTo(owner: string | undefined, viewer: Viewer): boolean {
  if (!owner) return false;
  return owner === viewer.owner || (owner.startsWith("guest:") && owner === viewer.guest);
}

function valid(p: Partial<PendingCheckout> | null | undefined, now: number): p is PendingCheckout {
  return !!p && typeof p.orderId === "string" && !!p.orderId && typeof p.orderRef === "string" && !!p.orderRef
    && typeof p.checkoutKey === "string" && !!p.checkoutKey && Number.isFinite(p.total) && Number.isFinite(p.savedAt)
    && now - (p.savedAt as number) < PENDING_MAX_AGE_MS;
}

/** Every waiting order kept in this browser, newest first. Broken or leftover entries are dropped. */
export function readPendingCheckouts(store: Store | null = local(), now = Date.now()): PendingCheckout[] {
  if (!store) return [];
  try {
    // Records of the first version had one shared slot and no session owner: they cannot be matched safely.
    store.removeItem(OLD_PENDING_KEY);
    const raw = store.getItem(PENDING_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw);
    const list = (Array.isArray(all) ? all : []).filter((p) => valid(p, now)) as PendingCheckout[];
    if (list.length !== (Array.isArray(all) ? all.length : -1)) write(store, list);
    return list.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    try { store.removeItem(PENDING_KEY); } catch { /* ignore */ }
    return [];
  }
}

function write(store: Store, list: PendingCheckout[]) {
  try {
    if (list.length) store.setItem(PENDING_KEY, JSON.stringify(list));
    else store.removeItem(PENDING_KEY);
  } catch { /* storage full or blocked */ }
}

/** Adds or updates this order's entry. Never touches another order's. */
export function savePendingCheckout(p: Omit<PendingCheckout, "savedAt">, store: Store | null = local(), now = Date.now()) {
  if (!store || !p.orderId || !p.orderRef || !p.checkoutKey) return;
  const rest = readPendingCheckouts(store, now).filter((o) => o.orderId !== p.orderId);
  write(store, [{ ...p, savedAt: now }, ...rest]);
}

/** The newest waiting order of anyone on this browser (for guards that must hold whoever placed it). */
export function readPendingCheckout(store: Store | null = local(), now = Date.now()): PendingCheckout | null {
  return readPendingCheckouts(store, now)[0] ?? null;
}

/** The newest waiting order of exactly this owner. Others' entries are hidden, never deleted. */
export function pendingCheckoutFor(viewer: Viewer, store: Store | null = local(), now = Date.now()): PendingCheckout | null {
  return readPendingCheckouts(store, now).find((p) => !!p.owner && p.owner === viewer.owner) ?? null;
}

/** Removes only the order that was settled. */
export function clearPendingCheckout(orderId: string | null | undefined, store: Store | null = local(), now = Date.now()) {
  if (!store || !orderId) return;
  const list = readPendingCheckouts(store, now);
  const rest = list.filter((p) => p.orderId !== orderId);
  if (rest.length !== list.length) write(store, rest);
}

export function saveCheckoutDraft(d: CheckoutDraft & { owner: string }, store: Store | null = session(), now = Date.now()) {
  if (!store || !d.owner) return;
  try { store.setItem(DRAFT_KEY, JSON.stringify({ ...d, savedAt: now })); } catch { /* ignore */ }
}

/** The draft, only for the owner who typed it (or the same guest session after signing in). Anything else is removed. */
export function readCheckoutDraft(viewer: Viewer, store: Store | null = session(), now = Date.now()): CheckoutDraft | null {
  if (!store) return null;
  try {
    store.removeItem(OLD_DRAFT_KEY); // no owner recorded: never shown
    const raw = store.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as CheckoutDraft;
    if (!d || typeof d !== "object" || !Number.isFinite(d.savedAt) || now - (d.savedAt as number) >= DRAFT_TTL_MS
        || !visibleTo(d.owner, viewer)) {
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
  try { store?.removeItem(DRAFT_KEY); store?.removeItem(OLD_DRAFT_KEY); } catch { /* ignore */ }
}

/** True when moving from one identity to the next must drop what checkout shows: any change except a guest signing in
 *  on the same browser session (their own details, seconds old). */
export function identityChangeDropsState(before: Viewer, after: Viewer): boolean {
  if (before.owner === after.owner) return false;
  return !(before.owner === before.guest && before.guest === after.guest);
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

/** Settled for good: the browser entry can go. Retry and waiting keep it; unknown (no answer) keeps it too. */
export function settles(action: ResumeAction): boolean {
  return action === "confirmed" || action === "closedPaid";
}
