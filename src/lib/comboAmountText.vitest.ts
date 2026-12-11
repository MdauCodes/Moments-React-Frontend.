import { describe, expect, it } from "vitest";
import { amountLine, amountText, packOfText, unitsPerPack } from "@/lib/combos";

describe("combo amounts in plain words", () => {
  it("single units say pieces, not a times sign", () => {
    expect(amountLine(60, null, 1)).toBe("60 pieces");
    expect(amountLine(1, null)).toBe("1 piece");
    expect(amountText(60, null).per).toBe("each");
  });

  it("packs say how many packs and the pieces inside", () => {
    expect(amountLine(1, "Carton of 250", 250)).toBe("1 carton, 250 pieces inside");
    expect(amountLine(3, "Carton of 250", 250)).toBe("3 cartons, 750 pieces inside");
    expect(amountLine(2, "Bale of 18")).toBe("2 bales, 36 pieces inside");
    expect(amountText(1, "Box of 50").main).toBe("1 box");
    expect(amountText(2, "Box of 50").main).toBe("2 boxes");
    expect(amountText(1, "Carton of 250").per).toBe("a carton");
  });

  it("an unknown pack word is a pack, and the units come from the name when not given", () => {
    expect(amountLine(2, "Pack of 50", 50)).toBe("2 packs, 100 pieces inside");
    expect(amountLine(1, "Sleeve 100")).toBe("1 sleeve, 100 pieces inside");
    expect(amountLine(1, "Dozen")).toBe("1 pack");
    expect(unitsPerPack("Carton of 1,000")).toBe(1000);
  });
});

describe("one pack in plain words", () => {
  it("says the pack and the pieces in it", () => {
    expect(packOfText("Carton of 40", 40)).toBe("Carton of 40 pieces");
    expect(packOfText("Bale of 18")).toBe("Bale of 18 pieces");
    expect(packOfText(null, 50)).toBe("Pack of 50 pieces");
    expect(packOfText(null, 1)).toBe("Single piece");
  });
});
