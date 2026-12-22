import { describe, expect, it, vi } from "vitest";
import { readSearchMode, searchCombos, writeSearchMode } from "./comboSearch";
import type { ComboCard } from "@/lib/combos";

const item = (name: string, lineTotal: number | null = 100) => ({ name, packName: null, quantity: 1, replacementCount: 0, lineTotal });
const combo = (name: string, over: Partial<ComboCard> & { items?: ReturnType<typeof item>[] } = {}): ComboCard => {
  const { items, ...rest } = over;
  return { id: name, slug: name, name, kind: null, size: "SMALL", pictureUrl: null, price: 1000, percent: 3, version: 1, inStock: true, itemsPreview: items ?? [item("Napkins")], ...rest };
};
const names = (hits: { card: ComboCard }[]) => hits.map((h) => h.card.name);

const JUICE = [
  combo("Juice Bar & Fruits Starter Pack", { kind: "Juice bars", size: "SMALL", price: 2666 }),
  combo("Juice Bar & Fruits Growing Pack", { kind: "Juice bars", size: "MEDIUM", price: 6731 }),
];
const COFFEE = [
  combo("Coffee Shop Starter Pack", { kind: "Cafes", size: "SMALL", price: 6669 }),
  combo("Coffee Shop Growing Pack", { kind: "Cafes", size: "MEDIUM", price: 9000 }),
  combo("Coffee Shop Chain Pack", { kind: "Cafes", size: "BIG", price: 20000 }),
];

describe("words", () => {
  it("treats simple plurals as equal", () => {
    const cards = [combo("Takeaway Cups"), combo("Cake Boxes"), combo("Berries Kit")];
    expect(names(searchCombos(cards, "cup").all)).toEqual(["Takeaway Cups"]);
    expect(names(searchCombos(cards, "box").all)).toEqual(["Cake Boxes"]);
    expect(names(searchCombos(cards, "berry").all)).toEqual(["Berries Kit"]);
  });

  it("ignores accents", () => {
    expect(searchCombos([combo("Morning", { kind: "Cafés" })], "cafe").total).toBe(1);
  });

  it("ranks a whole word above a word still being typed", () => {
    const cards = [combo("Cupcake cases", { price: 10 }), combo("Clear Cup", { price: 900 })];
    expect(names(searchCombos(cards, "cup").all)).toEqual(["Clear Cup", "Cupcake cases"]);
    expect(names(searchCombos(cards, "cups").all)).toEqual(["Clear Cup"]);
  });

  it("ranks a real cup inside above a name that only starts like it", () => {
    const cards = [combo("Cupcake Gift", { price: 10 }), combo("Cafe Morning", { items: [item("Clear cup")] })];
    expect(names(searchCombos(cards, "cup").all)).toEqual(["Cafe Morning", "Cupcake Gift"]);
  });

  it("only lets the last word be unfinished, from 3 letters", () => {
    const cards = [combo("Coffee Shop")];
    expect(searchCombos(cards, "coffee sho").total).toBe(1);
    expect(searchCombos(cards, "cof shop").total).toBe(0);
    expect(searchCombos(cards, "co").total).toBe(0);
    expect(searchCombos(cards, "cof combo").total).toBe(0);
  });
});

describe("matching and order", () => {
  it("orders name, then kind, then inside, and needs one product to hold every word", () => {
    const cards = [
      combo("Lunch Box", { items: [item("Clear cup"), item("Paper straw")] }),
      combo("Morning", { kind: "Clear cup sellers" }),
      combo("Clear Cup Set"),
      combo("Split", { items: [item("Clear lid"), item("Paper cup")] }),
    ];
    const r = searchCombos(cards, "clear cup");
    expect(r.all.map((h) => [h.card.name, h.match])).toEqual([["Clear Cup Set", "NAME"], ["Morning", "KIND"], ["Lunch Box", "INSIDE"]]);
  });

  it("orders inside matches by share of value, then price, then name", () => {
    const cards = [
      combo("Little", { price: 100, items: [item("Cup", 100), item("Bag", 900)] }),
      combo("Mostly", { price: 5000, items: [item("12oz printed cups", 900), item("Bag", 100)] }),
      combo("B same", { price: 200, items: [item("Cup", 500), item("Bag", 500)] }),
      combo("A same", { price: 200, items: [item("Cup", 500), item("Bag", 500)] }),
      combo("Cheaper", { price: 150, items: [item("Cup", 500), item("Bag", 500)] }),
      combo("Partial only", { price: 1, items: [item("Cupcake case", 100)] }),
    ];
    const r = searchCombos(cards, "cup");
    expect(names(r.all)).toEqual(["Mostly", "Cheaper", "A same", "B same", "Little", "Partial only"]);
    expect(r.all[0].reason).toBe("Combo, has 12oz printed cups");
  });

  it("copes with missing values", () => {
    const r = searchCombos([combo("X", { items: [item("Cup", null)] })], "cup");
    expect(r.all[0].share).toBe(0);
  });

  it("leaves out combos that cannot be bought", () => {
    const cards = [combo("Cup out", { inStock: false }), combo("Cup unpriced", { price: undefined }), combo("Cup fine")];
    expect(names(searchCombos(cards, "cup").all)).toEqual(["Cup fine"]);
    expect(searchCombos(cards, "cup").total).toBe(1);
  });

  it("does not promise a product that is left out or out of stock", () => {
    const c = combo("Box", { leftOut: ["Clear cup"], itemsPreview: [item("Clear cup"), { ...item("Paper cup"), inStock: false }, item("Straw")] });
    expect(searchCombos([c], "cup").total).toBe(0);
    expect(searchCombos([c], "straw").all[0].reason).toBe("Combo, has Straw");
    expect(searchCombos([c], "box").all[0].reason).toBe("Combo, 1 product");
  });

  it("says how many products are inside", () => {
    expect(searchCombos(JUICE, "juice").all[0].reason).toBe("Combo, 1 product");
    expect(searchCombos([combo("Cup", { items: [item("a"), item("b")] })], "cup").all[0].reason).toBe("Combo, 2 products");
  });
});

describe("fairness", () => {
  it("shows 2 of 18 combos containing a cup", () => {
    const cards = Array.from({ length: 18 }, (_, i) => combo(`Trade ${String.fromCharCode(65 + i)}`, { price: 100 + i, items: [item("12oz cup")] }));
    const r = searchCombos(cards, "cup");
    expect(r.best).toBeNull();
    expect(r.others).toHaveLength(2);
    expect(r.total).toBe(18);
    expect(r.all).toHaveLength(18);
  });

  it("never shows two sizes of one family, and Christmas season does not reorder", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-22T10:00:00+03:00"));
    const xmas = combo("Christmas Ka-sherehe", { kind: "Christmas", price: 9999, items: [item("Cup", 10), item("Bag", 990)] });
    const cafe = COFFEE.map((c) => ({ ...c, itemsPreview: [item("Cup")] }));
    const r = searchCombos([xmas, ...cafe], "cup");
    expect(names(r.others)).toEqual(["Coffee Shop Starter Pack", "Christmas Ka-sherehe"]);
    vi.useRealTimers();
  });

  it("puts one best match on top when the name is mostly typed", () => {
    const r = searchCombos(JUICE, "juice bar starter");
    expect(r.best?.card.name).toBe("Juice Bar & Fruits Starter Pack");
    expect(r.others).toHaveLength(0);
  });

  it("puts nothing on top for ties, one word, or too little of the name", () => {
    const tie = searchCombos(COFFEE, "coffee shop");
    expect(tie.best).toBeNull();
    expect(tie.others).toHaveLength(1); // one family
    expect(searchCombos(JUICE, "juice").best).toBeNull();
    expect(searchCombos(JUICE, "juice bar").best).toBeNull();
  });

  it("counts the best match in the 2", () => {
    const cards = [...JUICE, combo("Smoothie", { kind: "Juice bar starter" }), combo("Shake", { kind: "Juice bar starter" })];
    const r = searchCombos(cards, "juice bar starter");
    expect(r.best).not.toBeNull();
    expect(r.others).toHaveLength(1);
  });

  it("shows 2 combos for a filler word, and nothing for no match", () => {
    const r = searchCombos([...JUICE, ...COFFEE], "combos");
    expect(r.best).toBeNull();
    expect(r.others).toHaveLength(2);
    expect(r.total).toBe(5);
    expect(searchCombos(JUICE, "pizza").total).toBe(0);
    expect(searchCombos(JUICE, "  ").total).toBe(0);
  });
});

describe("remembered choice", () => {
  it("is kept for the visit", () => {
    expect(readSearchMode()).toBe("all");
    writeSearchMode("products");
    expect(window.sessionStorage.getItem("moments.searchMode.v1")).toBe("products");
    expect(readSearchMode()).toBe("products");
  });

  it("still works when storage is blocked", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    writeSearchMode("combos");
    expect(readSearchMode()).toBe("combos");
    get.mockRestore();
    set.mockRestore();
    writeSearchMode("all");
    expect(readSearchMode()).toBe("all");
  });
});
