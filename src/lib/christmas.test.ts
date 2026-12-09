// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { christmasActive } from "./christmas.ts";

const dec = new Date("2026-12-10T09:00:00Z");
const jul = new Date("2026-07-10T09:00:00Z");

describe("christmasActive", () => {
  it("is on in season", () => assert.equal(christmasActive("/products", "", dec, false), true));
  it("is off out of season", () =>
    assert.equal(christmasActive("/products", "", jul, false), false));
  it("honours ?xmas=1 and the stored flag", () => {
    assert.equal(christmasActive("/", "?xmas=1", jul, false), true);
    assert.equal(christmasActive("/", "", jul, true), true);
  });
  it("never on admin, staff or combos-test", () => {
    for (const p of ["/admin", "/admin/orders", "/staff/x", "/combos-test"])
      assert.equal(christmasActive(p, "?xmas=1", dec, true), false);
  });
});
