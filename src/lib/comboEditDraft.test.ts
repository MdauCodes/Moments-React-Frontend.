// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { DRAFT_MAX_AGE_MS, draftKey, draftScope, dropDraft, keepDraft, keptWhen, looksOffline, readDraft, sameForm, type DraftStore } from "./comboEditDraft.ts";

function memStore(): DraftStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe("combo edits kept on the device", () => {
  it("keeps, reads back and drops a copy per combo", () => {
    const s = memStore();
    assert.equal(keepDraft(s, "c1", { form: { name: "Cafe" }, baseVersion: 3, savedAt: 1000 }), true);
    assert.deepEqual(readDraft(s, "c1", 2000), { form: { name: "Cafe" }, baseVersion: 3, savedAt: 1000 });
    assert.equal(readDraft(s, "c2", 2000), null);
    dropDraft(s, "c1");
    assert.equal(readDraft(s, "c1", 2000), null);
  });

  it("forgets a copy older than two weeks, and a broken one", () => {
    const s = memStore();
    keepDraft(s, "old", { form: {}, baseVersion: null, savedAt: 0 });
    assert.equal(readDraft(s, "old", DRAFT_MAX_AGE_MS + 1), null);
    assert.equal(s.data.has(draftKey("old")), false);
    s.setItem(draftKey("bad"), "{not json");
    assert.equal(readDraft(s, "bad"), null);
    assert.equal(s.data.has(draftKey("bad")), false);
  });

  it("still works with no storage or a full one", () => {
    assert.equal(keepDraft(null, "x", { form: {}, baseVersion: null, savedAt: 1 }), false);
    assert.equal(readDraft(null, "x"), null);
    const full: DraftStore = { getItem: () => null, setItem: () => { throw new Error("QuotaExceeded"); }, removeItem: () => {} };
    assert.equal(keepDraft(full, "x", { form: {}, baseVersion: null, savedAt: 1 }), false);
  });

  it("compares forms and says when a copy was made", () => {
    assert.equal(sameForm({ a: 1, b: [1] }, { a: 1, b: [1] }), true);
    assert.equal(sameForm({ a: 1 }, { a: 2 }), false);
    const now = new Date(2026, 11, 9, 21, 40).getTime();
    assert.match(keptWhen(now - 60_000, now), /^today at 21:39$/);
    assert.match(keptWhen(new Date(2026, 11, 8, 9, 5).getTime(), now), /^8 Dec at 09:05$/);
  });

  it("tells a lost connection from a refusal", () => {
    assert.equal(looksOffline(new Error("anything"), false), true);
    assert.equal(looksOffline(new TypeError("Failed to fetch"), true), true);
    assert.equal(looksOffline(new Error("Percent too high"), true), false);
  });
  it("scopes the key by staff user, falling back to the combo id alone", () => {
    assert.equal(draftScope("u1", "c1"), "u1.c1");
    assert.equal(draftScope(null, "c1"), "c1");
    assert.equal(draftScope(undefined, "c1"), "c1");
    assert.notEqual(draftKey(draftScope("u1", "c1")), draftKey(draftScope("u2", "c1")));
  });
});
