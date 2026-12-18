// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DRAFT_TTL_MS,
  PENDING_MAX_AGE_MS,
  clearPendingCheckout,
  identityChangeDropsState,
  pendingCheckoutFor,
  readCheckoutDraft,
  readPendingCheckout,
  readPendingCheckouts,
  resumeActionFor,
  saveCheckoutDraft,
  savePendingCheckout,
  settles,
  viewerOf,
} from "./checkoutResume.ts";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => { m.set(k, v); },
    removeItem: (k: string) => { m.delete(k); },
    size: () => m.size,
  };
}

const HOUR = 3600000;
const A = viewerOf({ id: "A" }, "s1");
const B = viewerOf({ id: "B" }, "s1");
const guest = viewerOf(null, "s1");
const otherGuest = viewerOf(null, "s2");
const order = (id: string, owner: string) => ({ orderId: id, orderRef: "REF-" + id, checkoutKey: "k-" + id, total: 500, owner });

describe("waiting orders: one entry per order", () => {
  it("saving B keeps A (re-audit: one slot)", () => {
    const s = memory();
    savePendingCheckout(order("a", A.owner), s, 0);
    savePendingCheckout(order("b", B.owner), s, 1);
    assert.equal(pendingCheckoutFor(A, s, 2)?.orderId, "a");
    assert.equal(pendingCheckoutFor(B, s, 2)?.orderId, "b");
    assert.equal(readPendingCheckouts(s, 2).length, 2);
  });
  it("clearing one order leaves the other (re-audit: unscoped clear)", () => {
    const s = memory();
    savePendingCheckout(order("a", A.owner), s, 0);
    savePendingCheckout(order("b", B.owner), s, 1);
    clearPendingCheckout("a", s, 2);
    assert.equal(pendingCheckoutFor(A, s, 2), null);
    assert.equal(pendingCheckoutFor(B, s, 2)?.orderId, "b");
  });
  it("clearing with no order id clears nothing", () => {
    const s = memory();
    savePendingCheckout(order("a", A.owner), s, 0);
    clearPendingCheckout(undefined, s, 1);
    assert.equal(readPendingCheckout(s, 1)?.orderId, "a");
  });
  it("saving the same order again updates it in place", () => {
    const s = memory();
    savePendingCheckout(order("a", A.owner), s, 0);
    savePendingCheckout({ ...order("a", A.owner), total: 600 }, s, 5);
    const all = readPendingCheckouts(s, 6);
    assert.equal(all.length, 1);
    assert.equal(all[0].total, 600);
  });
  it("is still there at 24h30m and at 25h+ (re-audit: expiry gap); only leftovers past 7 days go", () => {
    const s = memory();
    savePendingCheckout(order("a", A.owner), s, 0);
    assert.equal(pendingCheckoutFor(A, s, 24.5 * HOUR)?.orderId, "a");
    assert.equal(pendingCheckoutFor(A, s, 26 * HOUR)?.orderId, "a");
    assert.equal(pendingCheckoutFor(A, s, PENDING_MAX_AGE_MS), null);
  });
  it("a broken store is emptied, not used", () => {
    const s = memory();
    s.setItem("mpk_pending_checkouts_v2", "{not json");
    assert.equal(readPendingCheckout(s), null);
  });
  it("first-version single-slot records are dropped (no session owner to match)", () => {
    const s = memory();
    s.setItem("mpk_pending_checkout_v1", JSON.stringify({ ...order("old", "guest"), savedAt: Date.now() }));
    assert.equal(readPendingCheckout(s), null);
    assert.equal(s.getItem("mpk_pending_checkout_v1"), null);
  });
});

describe("who sees a waiting order", () => {
  it("an account's order is hidden from another account and from a guest, but kept", () => {
    const s = memory();
    savePendingCheckout(order("a", A.owner), s, 0);
    assert.equal(pendingCheckoutFor(B, s, 1), null);
    assert.equal(pendingCheckoutFor(guest, s, 1), null);
    assert.equal(readPendingCheckout(s, 1)?.orderId, "a");
  });
  it("a guest's order is shown only to that guest session, never to an account signing in later (shared computer)", () => {
    const s = memory();
    savePendingCheckout(order("g", guest.owner), s, 0);
    assert.equal(pendingCheckoutFor(guest, s, 1)?.orderId, "g");
    assert.equal(pendingCheckoutFor(A, s, 1), null);
    assert.equal(pendingCheckoutFor(otherGuest, s, 1), null);
    assert.equal(readPendingCheckout(s, 1)?.orderId, "g", "kept, only hidden");
  });
  it("viewer ids", () => {
    assert.deepEqual(viewerOf({ id: 7 }, "s"), { owner: "7", guest: "guest:s" });
    assert.deepEqual(viewerOf(null, "s"), { owner: "guest:s", guest: "guest:s" });
  });
});

describe("form draft (personal details)", () => {
  it("comes back for the same owner within six hours and not after", () => {
    const s = memory();
    saveCheckoutDraft({ owner: A.owner, name: "Demo A", fulfillment: "PICKUP", detailsConfirmed: true }, s, 0);
    assert.equal(readCheckoutDraft(A, s, DRAFT_TTL_MS - 1)?.name, "Demo A");
    assert.equal(readCheckoutDraft(A, s, DRAFT_TTL_MS), null);
  });
  it("is never shown to another account, and is removed (re-audit: same tab after identity change)", () => {
    const s = memory();
    saveCheckoutDraft({ owner: A.owner, name: "Demo A", address: "Sample St" }, s, 0);
    assert.equal(readCheckoutDraft(B, s, 1), null);
    assert.equal(readCheckoutDraft(A, s, 1), null, "removed once someone else looked");
  });
  it("an account's draft is not shown to the guest after signing out", () => {
    const s = memory();
    saveCheckoutDraft({ owner: A.owner, name: "Demo A" }, s, 0);
    assert.equal(readCheckoutDraft(guest, s, 1), null);
  });
  it("a guest's draft follows the same session into a sign-in", () => {
    const s = memory();
    saveCheckoutDraft({ owner: guest.owner, name: "Guest" }, s, 0);
    assert.equal(readCheckoutDraft(A, s, 1)?.name, "Guest");
  });
  it("a draft without an owner (older version) is never shown", () => {
    const s = memory();
    s.setItem("mpk_checkout_draft_v1", JSON.stringify({ name: "Old", savedAt: 0 }));
    s.setItem("mpk_checkout_draft_v2", JSON.stringify({ name: "NoOwner", savedAt: 0 }));
    assert.equal(readCheckoutDraft(A, s, 1), null);
    assert.equal(s.size(), 0);
  });
});

describe("identity changes while checkout is open", () => {
  it("drops state for sign-out and account switches, keeps it for a guest signing in on the same session", () => {
    assert.equal(identityChangeDropsState(A, guest), true);
    assert.equal(identityChangeDropsState(A, B), true);
    assert.equal(identityChangeDropsState(guest, A), false);
    assert.equal(identityChangeDropsState(guest, viewerOf({ id: "A" }, "s2")), true);
    assert.equal(identityChangeDropsState(A, A), false);
  });
});

describe("what to do with a waiting order", () => {
  it("follows the store's payment status", () => {
    assert.equal(resumeActionFor({ status: "SUCCESS" }), "confirmed");
    assert.equal(resumeActionFor({ status: "CLOSED_ORDER_PAID" }), "closedPaid");
    assert.equal(resumeActionFor({ status: "FAILED" }), "retry");
    assert.equal(resumeActionFor({ status: "PROCESSING", noAttempt: true }), "retry");
    assert.equal(resumeActionFor({ status: "PROCESSING" }), "waiting");
    assert.equal(resumeActionFor({ status: "UNKNOWN" }), "unknown");
    assert.equal(resumeActionFor({ status: "FAILED", orderClosed: true }), "closed");
    assert.equal(resumeActionFor({ status: "PROCESSING", noAttempt: true, orderClosed: true }), "closed");
    assert.equal(resumeActionFor({ status: "PROCESSING", orderClosed: true }), "waiting");
  });
  it("only a paid outcome settles the browser entry; retry, waiting and no answer keep it", () => {
    assert.equal(settles("confirmed"), true);
    assert.equal(settles("closedPaid"), true);
    for (const a of ["retry", "waiting", "unknown", "closed"] as const) assert.equal(settles(a), false);
  });
});
