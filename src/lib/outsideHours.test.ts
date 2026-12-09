// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { cleanOutsideHoursMessage } from "./outsideHours.ts";

describe("cleanOutsideHoursMessage", () => {
  it("returns null for null, undefined, non-strings and blanks", () => {
    assert.equal(cleanOutsideHoursMessage(null), null);
    assert.equal(cleanOutsideHoursMessage(undefined), null);
    assert.equal(cleanOutsideHoursMessage(42), null);
    assert.equal(cleanOutsideHoursMessage("   "), null);
  });
  it("returns the trimmed server sentence otherwise", () => {
    assert.equal(cleanOutsideHoursMessage("  We're closed today.  "), "We're closed today.");
  });
});
