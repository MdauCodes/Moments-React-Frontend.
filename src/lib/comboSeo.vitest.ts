import { describe, expect, it, vi } from "vitest";
import { comboListHtml, comboPage, comboSitemapUrls, llmsComboSection, loadCombos } from "@/seo/comboSeo.js";

const card = {
  slug: "tea-shop",
  name: "Tea shop <start>",
  price: 1200,
  saving: 150,
  percent: 11,
  inStock: true,
  pictureUrl: "https://img/x.jpg",
  itemsPreview: [{ name: "Paper cup", packName: "Packet of 50", quantity: 2 }],
};

describe("combo pages for search", () => {
  it("builds a page with items, price, saving and Product/Offer data", () => {
    const page = comboPage({ card, detail: null });
    expect(page.urlPath).toBe("/combos/tea-shop");
    expect(page.canonicalPath).toBe("/combos/tea-shop/");
    expect(page.body).toContain("Paper cup: 2 × Packet of 50");
    expect(page.body).toContain("Tea shop &lt;start&gt;");
    expect(page.body).not.toContain("<start>");
    expect(page.body).toContain("Save ");
    expect(page.jsonLd[0]).toMatchObject({ "@type": "Product", offers: { "@type": "Offer", price: 1200, priceCurrency: "KES" } });
  });

  it("claims no offer when the store gives no price", () => {
    const page = comboPage({ card: { ...card, price: undefined }, detail: null });
    expect(page.jsonLd[0].offers).toBeUndefined();
    expect(page.title).not.toContain("KES");
  });

  it("does not claim stock for a combo that cannot be bought", () => {
    const page = comboPage({ card: { ...card, unavailableReason: "PACK_NO_LONGER_SOLD" }, detail: null });
    expect(page.body).not.toContain("In stock");
    expect(page.jsonLd[0].offers.availability).toBeUndefined();
  });

  it("returns null, not an error, when the list cannot be read", async () => {
    await expect(loadCombos(vi.fn().mockRejectedValue(new Error("down")), "x")).resolves.toBeNull();
    await expect(loadCombos(vi.fn().mockResolvedValue({ error: 1 }), "x")).resolves.toBeNull();
  });

  it("keeps a combo from its list card when its detail fails", async () => {
    const fetchJson = vi.fn(async (url: string) => {
      if (url === "x/api/v1/combos") return [card];
      throw new Error("429");
    });
    await expect(loadCombos(fetchJson, "x")).resolves.toEqual([{ card, detail: null }]);
  });

  it("lists combos in the sitemap, and keeps the old ones when the store is down", () => {
    expect(comboSitemapUrls([{ card, detail: null }]).map((u) => u.loc)).toEqual(["/combos/tea-shop/"]);
    const old = "<loc>https://momentspackaging.com/combos</loc><loc>https://momentspackaging.com/combos/old-one/</loc>";
    expect(comboSitemapUrls(null, old).map((u) => u.loc)).toEqual(["/combos/old-one/"]);
  });

  it("writes real links and an llms section, and nothing without combos", () => {
    expect(comboListHtml([{ card, detail: null }])).toContain('href="/combos/tea-shop/"');
    expect(llmsComboSection([{ card, detail: null }], "2026-12-22")).toContain("(/combos/tea-shop/)");
    expect(comboListHtml(null)).toBe("");
    expect(llmsComboSection(null)).toBe("");
  });
});
