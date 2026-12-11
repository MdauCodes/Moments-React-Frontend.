import { describe, expect, it } from "vitest";
import {
  confirmSentence, describeChange, kshToPercent, kshToShare, lightFor, marginAfterPercent, marginBeforeDiscount,
  percentToKsh, shareToKsh, shareToPercent,
} from "./comboProfit";

describe("comboProfit conversions", () => {
  it("percent to KSh and back", () => {
    expect(percentToKsh(14700, 5)).toBe(735);
    expect(kshToPercent(14700, 735)).toBe(5);
    expect(percentToKsh(14700, 8)).toBe(1176);
  });
  it("round trips through the margin share", () => {
    const base = marginBeforeDiscount(14700, 0, 11000)!; // 3700
    const share = kshToShare(735, base)!;
    expect(share).toBe(19.86);
    expect(shareToKsh(share, base)).toBe(735);
    expect(shareToPercent(14700, share, base)).toBe(5);
  });
  it("zero margin or missing cost has no share", () => {
    expect(kshToShare(100, 0)).toBeNull();
    expect(kshToShare(100, null)).toBeNull();
    expect(shareToKsh(10, 0)).toBeNull();
    expect(marginBeforeDiscount(1000, 0, null)).toBeNull();
  });
  it("zero discountable total gives zero percent", () => {
    expect(kshToPercent(0, 50)).toBe(0);
  });
  it("margin left after a percent", () => {
    const m = { sellingTotal: 14700, discountableTotal: 14700, coupons: 0, cost: 11000 };
    expect(marginAfterPercent(m, 5)).toBe(21.23);
    expect(marginAfterPercent(m, 0)).toBe(25.17);
    expect(marginAfterPercent({ ...m, cost: null }, 5)).toBeNull();
  });
});

describe("light", () => {
  it("boundaries", () => {
    expect(lightFor(10, null)).toBe("NONE");
    expect(lightFor(null, 10)).toBe("NONE");
    expect(lightFor(9.99, 10)).toBe("RED");
    expect(lightFor(10, 10)).toBe("AMBER");
    expect(lightFor(12.99, 10)).toBe("AMBER");
    expect(lightFor(13, 10)).toBe("GREEN");
  });
});

describe("confirm sentence", () => {
  it("matches the agreed style", () => {
    expect(confirmSentence(
      { percentOff: 5, discount: 735, marginPercent: 12.14 },
      { percentOff: 8, discount: 1176, marginPercent: 9.4 },
    )).toBe("Change discount from 5% (KSh 735) to 8% (KSh 1,176)? Margin left goes from 12.1% to 9.4%.");
  });
  it("says so when the margin is not known", () => {
    expect(confirmSentence({ percentOff: 5, discount: 735, marginPercent: null }, { percentOff: 8, discount: 1176, marginPercent: null })).toContain("cost is missing");
  });
  it("describes a change in plain words", () => {
    expect(describeChange("DISCOUNT", { percentOff: 5, discount: 735, marginPercent: 12.14 }, { percentOff: 8, discount: 1176, marginPercent: 9.4 }))
      .toBe("Discount: 5% (KSh 735), margin 12.1% to 8% (KSh 1,176), margin 9.4%");
  });
});
