import { describe, expect, it } from "vitest";
import { amountLine, amountText, cartPackName, packOfText } from "@/lib/combos";

describe("combo amounts follow the product's unit", () => {
  it("single units: packets, kg and pieces, one and many", () => {
    expect(amountLine(60, null, 1, "PKT")).toBe("60 packets");
    expect(amountLine(1, null, 1, "PKT")).toBe("1 packet");
    expect(amountLine(3, null, 1, "KGS")).toBe("3 kg");
    expect(amountLine(1, null, 1, "KGS")).toBe("1 kg");
    expect(amountLine(60, null, 1, "PCS")).toBe("60 pieces");
    expect(amountLine(1, null, 1, "PCS")).toBe("1 piece");
  });

  it("price wording: a packet, a kg, each for pieces", () => {
    expect(amountText(2, null, 1, "PKT").per).toBe("a packet");
    expect(amountText(2, null, 1, "KGS").per).toBe("a kg");
    expect(amountText(2, null, 1, "PCS").per).toBe("each");
    expect(amountText(2, null, 1, null).per).toBe("each");
  });

  it("packs count the inside in the unit", () => {
    expect(amountLine(3, "Carton of 20", 20, "PKT")).toBe("3 cartons, 60 packets inside");
    expect(amountLine(1, "Carton of 20", 20, "PKT")).toBe("1 carton, 20 packets inside");
    expect(amountLine(2, "Bale of 10", 10, "KGS")).toBe("2 bales, 20 kg inside");
    expect(amountLine(3, "Carton of 20", 20, "PCS")).toBe("3 cartons, 60 pieces inside");
    expect(packOfText("Carton of 20", 20, "PKT")).toBe("Carton of 20 packets");
    expect(packOfText("Carton of 20", 20, "PCS")).toBe("Carton of 20 pieces");
  });

  it("a single pack reads Single packet / piece / kg", () => {
    expect(packOfText(null, 1, "PKT")).toBe("Single packet");
    expect(packOfText(null, 1, "KGS")).toBe("Single kg");
    expect(packOfText(null, 1, "PCS")).toBe("Single piece");
  });

  it("no unit (an older store) keeps the pieces wording and never claims a unit", () => {
    expect(amountLine(60, null, 1, null)).toBe("60 pieces");
    expect(amountLine(60, null, 1)).toBe("60 pieces");
    expect(amountLine(3, "Carton of 20", 20, null)).toBe("3 cartons, 60 pieces inside");
    expect(amountLine(3, "Carton of 20", 20, undefined)).toBe("3 cartons, 60 pieces inside");
    expect(packOfText("Carton of 20", 20, null)).toBe("Carton of 20 pieces");
    expect(packOfText(null, 1, null)).toBe("Single piece");
    expect(packOfText(null, 1)).toBe("Single piece");
  });

  it("cart pack names only change once the unit is known", () => {
    expect(cartPackName("Carton of 20", 20, "PKT")).toBe("Carton of 20 packets");
    expect(cartPackName("Carton of 20", 20, null)).toBe("Carton of 20");
    expect(cartPackName(undefined, 1, "PKT")).toBe("");
    expect(cartPackName("Dozen", 12, "PCS")).toBe("Dozen");
    expect(cartPackName("Half carton", 10, "PKT")).toBe("Half carton");
  });
});
