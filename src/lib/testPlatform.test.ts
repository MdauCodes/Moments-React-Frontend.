// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { parseStoredPass, passUsable, shopGate, staffTestGoFor } from "./testPlatform.ts";

const NOW = Date.parse("2026-12-05T12:00:00Z");
const good = { pass: "P1", expiresAt: "2026-12-05T13:00:00Z" };
const old = { pass: "P1", expiresAt: "2026-12-05T11:00:00Z" };

describe("test pass", () => {
  it("usable only with a value and not run out", () => {
    assert.equal(passUsable(good, NOW), true);
    assert.equal(passUsable(old, NOW), false);
    assert.equal(passUsable({ pass: "P1" }, NOW), true);
    assert.equal(passUsable({ pass: " " }, NOW), false);
    assert.equal(passUsable(null, NOW), false);
  });
  it("parses what was stored", () => {
    assert.deepEqual(parseStoredPass(JSON.stringify(good)), good);
    assert.equal(parseStoredPass("nope"), null);
    assert.equal(parseStoredPass(null), null);
    assert.equal(parseStoredPass('{"x":1}'), null);
  });
});

describe("shop-test gate", () => {
  const base = { testHost: true, staffMode: false, pathname: "/deals", pass: null, inFrame: false, now: NOW };
  it("off on the live shop, the staff build and locally", () => {
    assert.equal(shopGate({ ...base, testHost: false }), "off");
    assert.equal(shopGate({ ...base, staffMode: true }), "off");
  });
  it("callback pages open without a pass", () => {
    assert.equal(shopGate({ ...base, pathname: "/auth/test-callback" }), "callback");
    assert.equal(shopGate({ ...base, pathname: "/auth/test-pass" }), "redeem");
  });
  it("no pass or an old one: redirect (or a message inside a frame)", () => {
    assert.equal(shopGate(base), "redirect");
    assert.equal(shopGate({ ...base, pass: old }), "redirect");
    assert.equal(shopGate({ ...base, inFrame: true }), "frame-no-pass");
  });
  it("a usable pass is checked with the store", () => {
    assert.equal(shopGate({ ...base, pass: good }), "check");
    assert.equal(shopGate({ ...base, pass: good, inFrame: true }), "check");
  });
});

describe("staff-test target", () => {
  it("combos test vs the admin", () => {
    assert.equal(staffTestGoFor("/combos-test"), "combos-test");
    assert.equal(staffTestGoFor("/admin/orders"), "test-shop-admin");
    assert.equal(staffTestGoFor("/"), "test-shop-admin");
  });
});
