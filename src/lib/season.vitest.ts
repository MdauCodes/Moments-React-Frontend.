import { describe, expect, it } from "vitest";
import { isChristmasSeason } from "./season";

describe("isChristmasSeason (Nairobi time)", () => {
  it("is false at 30 Nov 23:00 Nairobi", () => {
    expect(isChristmasSeason(new Date("2026-11-30T23:00:00+03:00"))).toBe(false);
  });
  it("is true at 1 Dec 00:30 Nairobi", () => {
    expect(isChristmasSeason(new Date("2026-12-01T00:30:00+03:00"))).toBe(true);
  });
  it("is true on 6 Jan", () => {
    expect(isChristmasSeason(new Date("2027-01-06T23:30:00+03:00"))).toBe(true);
  });
  it("is false on 7 Jan", () => {
    expect(isChristmasSeason(new Date("2027-01-07T00:30:00+03:00"))).toBe(false);
  });
});
