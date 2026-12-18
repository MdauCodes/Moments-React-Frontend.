// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DRAFT_TTL_MS,
  PENDING_TTL_MS,
  clearPendingCheckout,
  ownerOf,
  pendingCheckoutFor,
  readCheckoutDraft,
  readPendingCheckout,
  resumeActionFor,
  saveCheckoutDraft,
  savePendingCheckout,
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

describe("waiting order", () => {
  it("is kept for a day, then forgotten", () => {
    const s = memory();
    savePendingCheckout({ orderId: "o1", orderRef: "ORD-1", checkoutKey: "k1", total: 2000 }, s, 1000);
    assert.equal(readPendingCheckout(s, 1000 + PENDING_TTL_MS - 1)?.orderRef, "ORD-1");
    assert.equal(readPendingCheckout(s, 1000 + PENDING_TTL_MS), null);
    assert.equal(s.size(), 0);
  });
  it("needs an id, a reference and a key", () => {
    const s = memory();
    savePendingCheckout({ orderId: "o1", orderRef: "", checkoutKey: "k1", total: 1 }, s);
    assert.equal(readPendingCheckout(s), null);
  });
  it("a broken record is removed, not used", () => {
    const s = memory();
    s.setItem("mpk_pending_checkout_v1", "{not json");
    assert.equal(readPendingCheckout(s), null);
    assert.equal(s.size(), 0);
  });
  it("can be cleared", () => {
    const s = memory();
    savePendingCheckout({ orderId: "o1", orderRef: "ORD-1", checkoutKey: "k1", total: 5 }, s);
    clearPendingCheckout(s);
    assert.equal(readPendingCheckout(s), null);
  });
});

describe("whose waiting order", () => {
  it("an account's order is hidden from anyone else, but kept", () => {
    const s = memory();
    savePendingCheckout({ orderId: "o1", orderRef: "ORD-1", checkoutKey: "k1", total: 5, owner: "u1" }, s);
    assert.equal(pendingCheckoutFor("u1", s)?.orderRef, "ORD-1");
    assert.equal(pendingCheckoutFor("guest", s), null);
    assert.equal(pendingCheckoutFor("u2", s), null);
    assert.equal(readPendingCheckout(s)?.orderRef, "ORD-1");
  });
  it("a guest's order is still theirs after signing in", () => {
    const s = memory();
    savePendingCheckout({ orderId: "o1", orderRef: "ORD-1", checkoutKey: "k1", total: 5, owner: "guest" }, s);
    assert.equal(pendingCheckoutFor("u1", s)?.orderRef, "ORD-1");
  });
  it("owner from the signed-in user", () => {
    assert.equal(ownerOf({ id: 7 }), "7");
    assert.equal(ownerOf(null), "guest");
  });
});

describe("form draft", () => {
  it("comes back within six hours and not after", () => {
    const s = memory();
    saveCheckoutDraft({ name: "Test", fulfillment: "PICKUP", detailsConfirmed: true }, s, 0);
    assert.equal(readCheckoutDraft(s, DRAFT_TTL_MS - 1)?.name, "Test");
    assert.equal(readCheckoutDraft(s, DRAFT_TTL_MS), null);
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
});
