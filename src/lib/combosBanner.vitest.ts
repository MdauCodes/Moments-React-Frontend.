import { describe, expect, it } from "vitest";
import {
  bannerBadge, bannerHeadline, bannerStyleOf, bannerTheme, furthestStep, insideView, pictureFileProblem, pictureRefusalText,
  pickableCount, previewFromItems, stepProblems, swapsText, type StepInput,
} from "./combos";

describe("banner theme choice", () => {
  it("uses the store's style", () => {
    expect(bannerTheme("FRESH").style).toBe("FRESH");
    expect(bannerTheme("WARM").style).toBe("WARM");
    expect(bannerTheme("DARK").style).toBe("DARK");
    expect(bannerTheme("BOLD").style).toBe("BOLD");
  });
  it("reads the style loosely", () => {
    expect(bannerStyleOf(" fresh ")).toBe("FRESH");
  });
  it("falls back to BOLD when missing or unknown", () => {
    expect(bannerTheme(undefined).style).toBe("BOLD");
    expect(bannerTheme(null).style).toBe("BOLD");
    expect(bannerTheme("NEON").style).toBe("BOLD");
  });
  it("gives each style its own colours", () => {
    const roots = new Set(["BOLD", "FRESH", "WARM", "DARK"].map((s) => bannerTheme(s).root));
    expect(roots.size).toBe(4);
  });
});

describe("banner words", () => {
  it("headline falls back to the name", () => {
    expect(bannerHeadline({ name: "Cafe set", headline: null })).toBe("Cafe set");
    expect(bannerHeadline({ name: "Cafe set", headline: "  " })).toBe("Cafe set");
    expect(bannerHeadline({ name: "Cafe set", headline: "Brew more, spend less" })).toBe("Brew more, spend less");
  });
  it("badge: staff words, else Save X%, else none", () => {
    expect(bannerBadge({ badgeText: "Hot deal", percent: 10 })).toBe("Hot deal");
    expect(bannerBadge({ badgeText: "", percent: 12.5 })).toBe("Save 12.5%");
    expect(bannerBadge({ badgeText: null, percent: 0 })).toBeNull();
  });
  it("swaps text", () => {
    expect(swapsText(0)).toBeNull();
    expect(swapsText(undefined)).toBeNull();
    expect(swapsText(1)).toBe("1 swap");
    expect(swapsText(4)).toBe("4 swaps");
  });
});

describe("what is inside list", () => {
  const items = ["a", "b", "c", "d", "e", "f"];
  it("closed: two shown, two faded, the rest hidden", () => {
    expect(insideView(items, false)).toEqual({ shown: ["a", "b"], faded: ["c", "d"], hiddenCount: 2, canExpand: true });
  });
  it("closed with three: all three shown", () => {
    expect(insideView(["a", "b", "c"], false)).toEqual({ shown: ["a", "b", "c"], faded: [], hiddenCount: 0, canExpand: true });
  });
  it("closed with four: two shown, two faded", () => {
    expect(insideView(["a", "b", "c", "d"], false)).toMatchObject({ shown: ["a", "b"], faded: ["c", "d"], hiddenCount: 0 });
  });
  it("open: everything", () => {
    expect(insideView(items, true)).toEqual({ shown: items, faded: [], hiddenCount: 0, canExpand: true });
  });
  it("empty: nothing to open", () => {
    expect(insideView([], false).canExpand).toBe(false);
  });
  it("builds the preview from the combo page's items", () => {
    expect(previewFromItems([{ productName: "Cup", packName: null, quantity: 2 }])).toEqual([{ name: "Cup", packName: null, quantity: 2, replacementCount: 0, productId: null, imageUrl: null, unitPrice: null, lineTotal: null }]);
  });
});

describe("staff steps", () => {
  const base: StepInput = { name: "Cafe", headline: "", tagline: "", badgeText: "", itemCount: 2, percentOff: "10", largestPercent: 20, startsAt: "", endsAt: "" };
  it("basics needs a name and short banner words", () => {
    expect(stepProblems("basics", { ...base, name: " " })).toHaveLength(1);
    expect(stepProblems("basics", { ...base, headline: "x".repeat(61) })).toHaveLength(1);
    expect(stepProblems("basics", base)).toEqual([]);
  });
  it("products needs two", () => {
    expect(stepProblems("products", { ...base, itemCount: 1 })).toHaveLength(1);
  });
  it("offer: above 0, within the limit, end after start", () => {
    expect(stepProblems("offer", { ...base, percentOff: "0" })).toHaveLength(1);
    expect(stepProblems("offer", { ...base, percentOff: "25" })[0]).toMatch(/20%/);
    expect(stepProblems("offer", { ...base, largestPercent: null, percentOff: "25" })).toEqual([]);
    expect(stepProblems("offer", { ...base, startsAt: "2026-12-10T10:00", endsAt: "2026-12-09T10:00" })).toHaveLength(1);
  });
  it("cannot go past the first unfinished step", () => {
    expect(furthestStep({ ...base, name: "" })).toBe(0);
    expect(furthestStep({ ...base, itemCount: 0 })).toBe(1);
    expect(furthestStep({ ...base, percentOff: "" })).toBe(2);
    expect(furthestStep(base)).toBe(4);
  });
  it("picture files: type and size", () => {
    expect(pictureFileProblem({ type: "image/png", size: 1000 })).toBeNull();
    expect(pictureFileProblem({ type: "image/gif", size: 1000 })).toMatch(/PNG/);
    expect(pictureFileProblem({ type: "image/webp", size: 9 * 1024 * 1024 })).toMatch(/8 MB/);
  });
  it("a store refusal of a picture is shown in its own words, without raw JSON", () => {
    expect(pictureRefusalText(400, "Only PNG, JPEG or WebP pictures can be uploaded.")).toBe("Only PNG, JPEG or WebP pictures can be uploaded.");
    expect(pictureRefusalText(400, 'The picture could not be made: Gemini rejected the request (HTTP 403): {\n  "error": {}\n}'))
      .toBe("The picture could not be made: Gemini rejected the request (HTTP 403)");
    expect(pictureRefusalText(500, "boom")).toBeNull();
    expect(pictureRefusalText(401, "expired")).toBeNull();
    expect(pictureRefusalText(undefined, "network")).toBeNull();
  });
});

describe("one swap count", () => {
  it("counts only replacements a customer can pick (in stock)", () => {
    expect(pickableCount([{ inStock: true }, { inStock: false }])).toBe(1);
    expect(pickableCount(null)).toBe(0);
    const [p] = previewFromItems([{ productName: "Cup", packName: null, quantity: 1, inStockReplacements: [{ inStock: true }, { inStock: false }] as never }]);
    expect(p.replacementCount).toBe(1);
  });
});
