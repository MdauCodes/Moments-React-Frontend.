// Run with `npm test`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { currentClosure, holidayMessage } from "./holidayClosure.ts";

const at = (nairobi: string) => new Date(`${nairobi}+03:00`);

describe("holiday closures", () => {
  it("warns before Christmas while orders are still prepared", () => {
    assert.equal(currentClosure(at("2026-12-24T17:59:59")), null);
    assert.match(holidayMessage(at("2026-12-23T12:00:00"))!, /closed Friday 25 to Sunday 27 December.*6pm on Thursday 24 December.*Monday 28 December/);
  });
  it("runs from Thursday 6pm to Monday opening", () => {
    for (const t of ["2026-12-24T18:00:00", "2026-12-25T09:00:00", "2026-12-27T23:59:00", "2026-12-28T08:19:59"]) {
      assert.equal(currentClosure(at(t))?.back, "Monday 28 December", t);
      assert.match(holidayMessage(at(t))!, /away for the holidays.*Monday 28 December/);
    }
  });
  it("moves on to New Year once the team is back", () => {
    assert.equal(currentClosure(at("2026-12-28T08:20:00")), null);
    assert.match(holidayMessage(at("2026-12-28T08:20:00"))!, /closed Friday 1 to Sunday 3 January/);
    assert.equal(currentClosure(at("2027-01-02T10:00:00"))?.back, "Monday 4 January");
  });
  it("disappears by itself after New Year", () => {
    assert.equal(holidayMessage(at("2027-01-04T08:20:00")), null);
    assert.equal(currentClosure(at("2027-01-04T08:20:00")), null);
  });
});
