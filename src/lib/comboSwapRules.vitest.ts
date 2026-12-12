import { describe, expect, it } from "vitest";
import { ksh, savingText } from "@/lib/comboSaving";
import {
  canLower,
  clampQuantity,
  differenceText,
  lowestQuantity,
  sameAmount,
  swapHeadline,
  swappedQuantity,
  MARGIN_FLOOR_PERCENT,
} from "@/lib/comboSwapRules";

describe("savingText (one rule for cards, page and table)", () => {
  it("shows the percent under KES 100", () => {
    expect(savingText({ price: 15, saving: 0.75, percent: 5 })).toBe("5% off");
    expect(savingText({ price: 99, percent: 7.5 })).toBe("7.5% off");
  });
  it("shows the percent when the saving is under KSh 100, shillings from KSh 100", () => {
    expect(savingText({ price: 100, saving: 5, percent: 5 })).toBe("5% off");
    expect(savingText({ price: 1174, saving: 36, percent: 3 })).toBe("3% off");
    expect(savingText({ price: 20055, saving: 1056, percent: 5 })).toBe("Save KSh 1,056");
    expect(savingText({ price: 13960, saving: 735, percent: 5 })).toBe("Save KSh 735");
    expect(savingText({ price: 2000, percent: 10 })).toBe("Save KSh 200");
  });
  it("says nothing without a saving", () => {
    expect(savingText({ price: 500, saving: 0, percent: 0 })).toBeNull();
    expect(savingText({ price: null })).toBeNull();
  });
  it("works out the percent when only the saving is known", () => {
    expect(savingText({ price: 95, saving: 5 })).toBe("5% off");
  });
  it("formats shillings with commas", () => {
    expect(ksh(14695)).toBe("KSh 14,695");
  });
});

describe("swaps keep the amount", () => {
  it("counts pieces across pack sizes", () => {
    expect(sameAmount(2, 100, 1)).toBe(200);
    expect(sameAmount(250, 1, 100)).toBe(3);
    expect(sameAmount(600, 1, 1)).toBe(600);
  });
  it("never goes under the slot's own amount on a Fixed combo", () => {
    expect(
      swappedQuantity({ quantity: 120, packQuantity: 1 }, 1, { quantity: 100, packQuantity: 1 }),
    ).toBe(120);
    expect(
      swappedQuantity({ quantity: 2, packQuantity: 100 }, 1, { quantity: 2, packQuantity: 100 }),
    ).toBe(200);
  });
});

describe("how low a customer may go", () => {
  const fixed = {
    editable: false,
    minQuantity: 100,
    quantity: 100,
    unitPrice: 25,
    value: 5675,
    lowestValue: null,
  };
  it("a Fixed combo stops at its own amount", () => {
    expect(lowestQuantity(fixed)).toBe(100);
    expect(canLower(fixed)).toBe(false);
    expect(canLower({ ...fixed, quantity: 101 })).toBe(true);
  });
  it("an editable combo stops at its lowest value", () => {
    // value 30,000, lowest 28,630: this line (600 at 15 = 9,000) may drop by 1,370 = 91 units, to 509
    const e = {
      editable: true,
      minQuantity: 1,
      quantity: 600,
      unitPrice: 15,
      value: 30000,
      lowestValue: 28630,
    };
    expect(lowestQuantity(e)).toBe(509);
    expect(canLower(e)).toBe(true);
    expect(canLower({ ...e, quantity: 509, value: 30000 - 91 * 15 })).toBe(false);
  });
  it("an editable combo with lots of room goes down to 1", () => {
    expect(
      lowestQuantity({
        editable: true,
        minQuantity: 1,
        quantity: 5,
        unitPrice: 250,
        value: 50000,
        lowestValue: 28630,
      }),
    ).toBe(1);
  });
  it("a typed amount is kept inside the rules", () => {
    expect(clampQuantity(3, 100)).toBe(100);
    expect(clampQuantity(250.4, 100)).toBe(250);
    expect(clampQuantity(Number.NaN, 7)).toBe(7);
    expect(clampQuantity(10_000_000, 1)).toBe(100_000);
  });
  it("leaves the margin floor unset until the owner picks it", () => {
    expect(MARGIN_FLOOR_PERCENT).toBeNull();
  });
});

describe("words", () => {
  it("says the price difference plainly", () => {
    expect(differenceText(700)).toBe("KSh 700 more");
    expect(differenceText(-150)).toBe("KSh 150 less");
    expect(differenceText(0.2)).toBe("Same price");
  });
  it("says what can be swapped in a few words", () => {
    expect(swapHeadline(["Tech", "Pan"], 3)).toBe("Swap Tech ↔ Pan");
    expect(swapHeadline(["Tech", "Pan", "Dune"], 3)).toBe("Swap Tech, Pan or Dune");
    expect(swapHeadline([], 2)).toBe("Swap 2 products");
    expect(swapHeadline([], 1)).toBe("Swap 1 product");
    expect(swapHeadline(null, 0)).toBeNull();
  });
});

describe("saving text never shows nothing as a saving", () => {
  it("a percent that rounds to 0 shows no saving at all", () => {
    expect(savingText({ price: 80, percent: 0.03 })).toBeNull();
    expect(savingText({ price: 150, saving: 0.2, percent: 0.04 })).toBeNull();
  });
});
