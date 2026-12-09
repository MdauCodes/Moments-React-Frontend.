// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { carryRiderPhone, isValidKenyanPhone, normalizePhone } from "./kenyanPhone.ts";

describe("Kenyan phone numbers", () => {
  it("accepts 07 and 01 numbers however they are typed", () => {
    for (const p of ["0712345678", "0114 000 000", "+254 114 000 000", "254114000000", "114000000", "+2540114000000"]) {
      assert.equal(isValidKenyanPhone(p), true, p);
      assert.match(normalizePhone(p), /^\+254[17]\d{8}$/, p);
    }
    assert.equal(normalizePhone("0114 000 000"), "+254114000000");
  });

  it("refuses incomplete and other numbers", () => {
    for (const p of ["", "0", "011400000", "01140000000", "0212345678", "+255114000000"]) {
      assert.equal(isValidKenyanPhone(p), false, p);
    }
  });
});

describe("carrying the rider number to the M-Pesa box", () => {
  it("fills an empty box, and one left holding a single digit", () => {
    assert.equal(carryRiderPhone("", "0114000000", null), "0114000000");
    assert.equal(carryRiderPhone("0", "0114000000", null), "0114000000");
  });

  it("follows a correction to the rider number", () => {
    assert.equal(carryRiderPhone("0114000000", "0114000001", "0114000000"), "0114000001");
  });

  it("keeps a different number the customer pays from", () => {
    assert.equal(carryRiderPhone("0712345678", "0114000000", null), "0712345678");
    assert.equal(carryRiderPhone("0712345678", "0114000001", "0114000000"), "0712345678");
  });

  it("never copies an incomplete rider number", () => {
    assert.equal(carryRiderPhone("", "0", null), "");
  });
});
