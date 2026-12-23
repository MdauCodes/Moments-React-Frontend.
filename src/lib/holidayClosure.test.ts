// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { awayNow, awayWithinADay } from "./holidayClosure.ts";

const at = (nairobi: string) => new Date(`${nairobi}+03:00`);

describe("holiday closures", () => {
  it("is away from Thursday 6pm to Monday opening, both holidays", () => {
    for (const t of ["2026-12-24T18:00:00", "2026-12-25T09:00:00", "2026-12-28T08:19:59", "2026-12-31T18:00:00", "2027-01-03T12:00:00"])
      assert.equal(awayNow(at(t)), true, t);
    for (const t of ["2026-12-24T17:59:59", "2026-12-28T08:20:00", "2026-12-30T12:00:00", "2027-01-04T08:20:00"])
      assert.equal(awayNow(at(t)), false, t);
  });
  it("drops the 24 hour promise from a day before", () => {
    assert.equal(awayWithinADay(at("2026-12-23T17:59:00")), false);
    assert.equal(awayWithinADay(at("2026-12-24T10:00:00")), true);
    assert.equal(awayWithinADay(at("2026-12-29T10:00:00")), false);
    assert.equal(awayWithinADay(at("2027-01-04T09:00:00")), false);
  });
});
