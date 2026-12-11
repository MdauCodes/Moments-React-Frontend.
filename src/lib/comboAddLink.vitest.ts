import { describe, expect, it } from "vitest";
import { shouldAutoAdd } from "@/lib/comboAddLink";

const ok = { loaded: true, blocked: false };

describe("shouldAutoAdd", () => {
  it("adds for add=1 when the combo can be bought", () => {
    expect(shouldAutoAdd("?add=1", ok)).toBe(true);
    expect(shouldAutoAdd("?cart=g1&add=1", ok)).toBe(true);
  });
  it("does nothing without the param", () => {
    expect(shouldAutoAdd("", ok)).toBe(false);
    expect(shouldAutoAdd("?cart=g1", ok)).toBe(false);
  });
  it("does nothing when ended, out of stock or not loaded", () => {
    expect(shouldAutoAdd("?add=1", { loaded: true, blocked: true })).toBe(false);
    expect(shouldAutoAdd("?add=1", { loaded: false, blocked: false })).toBe(false);
  });
  it("ignores other values", () => {
    expect(shouldAutoAdd("?add=0", ok)).toBe(false);
    expect(shouldAutoAdd("?add=yes", ok)).toBe(false);
  });
});
