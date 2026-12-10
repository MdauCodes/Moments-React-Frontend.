import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { firstFew, previewNames, relatedCombos, relatedProducts, type ComboCard } from "@/lib/combos";

const list = vi.fn();
const getProductBySlug = vi.fn();
const getProducts = vi.fn();
vi.mock("@/services/comboApi", () => ({ comboApi: { list: (...a: unknown[]) => list(...a) } }));
vi.mock("@/services/api", () => ({ api: { getProductBySlug: (...a: unknown[]) => getProductBySlug(...a), getProducts: (...a: unknown[]) => getProducts(...a) } }));
vi.mock("@/components/ProductCard", () => ({ ProductCard: ({ product }: { product: { name: string } }) => <div data-testid="product-card">{product.name}</div> }));
vi.mock("@/components/ConfiguratorModal", () => ({ ConfiguratorModal: () => null }));

import { RelatedCombos } from "./RelatedCombos";
import { RelatedProducts } from "./RelatedProducts";
import { ComboListCard } from "./ComboListCard";

const combo = (slug: string, kind: string | null, size: ComboCard["size"], names: string[] = []): ComboCard => ({
  id: slug, slug, name: slug, kind, size, pictureUrl: null, version: 1, inStock: true, price: 100,
  itemsPreview: names.map((name) => ({ name, packName: null, quantity: 1, replacementCount: 0 })),
});

beforeEach(() => { list.mockReset(); getProductBySlug.mockReset(); getProducts.mockReset(); });
afterEach(cleanup);

describe("combo card helpers", () => {
  it("previewNames keeps the first three names and says when more follow", () => {
    expect(previewNames([{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }])).toEqual({ names: ["A", "B", "C"], more: true });
    expect(previewNames([{ name: "A" }, { name: " " }, { name: "B" }])).toEqual({ names: ["A", "B"], more: false });
    expect(previewNames(null)).toEqual({ names: [], more: false });
  });

  it("firstFew keeps 5 and says when more are left out", () => {
    expect(firstFew([1, 2, 3, 4, 5, 6])).toEqual({ shown: [1, 2, 3, 4, 5], more: true });
    expect(firstFew([1, 2])).toEqual({ shown: [1, 2], more: false });
  });

  it("relatedCombos puts the same kind first, then the same size, and leaves the combo itself out", () => {
    const all = [combo("other-big", "Bakery", "BIG"), combo("cafe-small", "Cafe", "SMALL"), combo("me", "Cafe", "MEDIUM"),
      combo("other-medium", "Bakery", "MEDIUM"), combo("cafe-medium", " cafe ", "MEDIUM"), combo("none", null, "SMALL")];
    expect(relatedCombos(all, all[2]).map((c) => c.slug)).toEqual(["cafe-medium", "cafe-small", "other-medium", "other-big", "none"]);
    expect(relatedCombos(all, all[2], 2)).toHaveLength(2);
  });

  it("relatedProducts puts the combo's products first, then takes like products from each kind in turn, each once", () => {
    const own = [{ id: "cup", subcategoryId: "cups" }, { id: "plate", subcategoryId: "plates" }];
    const similar = [{ id: "cup" }, { id: "cup2", subcategoryId: "cups" }, { id: "cup3", subcategoryId: "cups" }, { id: "plate2", subcategoryId: "plates" }].map((p) => ({ subcategoryId: "cups", ...p }));
    similar[3].subcategoryId = "plates";
    expect(relatedProducts(own, similar, 5).map((p) => p.id)).toEqual(["cup", "plate", "cup2", "plate2", "cup3"]);
    expect(relatedProducts(own, similar, 3)).toHaveLength(3);
  });
});

describe("combo card", () => {
  it("shows the first few products, then …, and a button to open the combo", () => {
    render(<MemoryRouter><ComboListCard card={combo("bakery-box", "Bakery", "SMALL", ["Box", "Bag", "Label", "Ribbon"])} /></MemoryRouter>);
    expect(screen.getByTestId("combo-names").textContent).toBe("Box, Bag, Label, …");
    expect(screen.getByRole("link", { name: "See this combo: bakery-box" }).getAttribute("href")).toBe("/combos/bakery-box");
  });
});

describe("combo page rows", () => {
  it("shows a row of related combos, same kind first, without this one", async () => {
    list.mockResolvedValue([combo("me", "Cafe", "SMALL"), combo("bakery", "Bakery", "SMALL"), combo("cafe-big", "Cafe", "BIG")]);
    render(<MemoryRouter><RelatedCombos current={{ slug: "me", kind: "Cafe", size: "SMALL" }} /></MemoryRouter>);
    const row = await screen.findByTestId("related-combos-row");
    expect(within(row).getAllByTestId("related-combo").map((li) => li.getAttribute("aria-label") ?? li.querySelector("article")?.getAttribute("aria-label"))).toEqual(["cafe-big", "bakery"]);
    expect(screen.getByRole("link", { name: "See all combos" }).getAttribute("href")).toBe("/combos");
  });

  it("hides the combos row when there is no other combo", async () => {
    list.mockResolvedValue([combo("me", "Cafe", "SMALL")]);
    render(<MemoryRouter><RelatedCombos current={{ slug: "me", kind: "Cafe", size: "SMALL" }} /></MemoryRouter>);
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(screen.queryByTestId("related-combos")).toBeNull();
  });

  it("shows the combo's own products first, then like products, and never a stand-in product", async () => {
    getProductBySlug.mockImplementation(async (slug: string) =>
      slug === "cup" ? { id: "p-cup", slug, name: "Paper cup", subcategoryId: "cups" }
        : slug === "lid" ? { id: "mock-lid", slug, name: "Stand-in lid", subcategoryId: "lids" } : null);
    getProducts.mockResolvedValue([{ id: "p-cup", name: "Paper cup", subcategoryId: "cups" }, { id: "p-cup8", name: "8oz cup", subcategoryId: "cups" }]);
    render(<MemoryRouter><RelatedProducts items={[
      { name: "Paper cup", packName: null, quantity: 1, replacementCount: 0, productId: "p-cup", productSlug: "cup" },
      { name: "Lid", packName: null, quantity: 1, replacementCount: 0, productId: "p-lid", productSlug: "lid" },
    ]} /></MemoryRouter>);
    const row = await screen.findByTestId("related-products-row");
    expect(within(row).getAllByTestId("product-card").map((d) => d.textContent)).toEqual(["Paper cup", "8oz cup"]);
    expect(getProducts).toHaveBeenCalledWith({ subcategoryId: ["cups"], size: 24 });
  });

  it("shows nothing when no product can be found", async () => {
    getProductBySlug.mockResolvedValue(null);
    render(<MemoryRouter><RelatedProducts items={[{ name: "Cup", packName: null, quantity: 1, replacementCount: 0, productId: "p", productSlug: "cup" }]} /></MemoryRouter>);
    await waitFor(() => expect(getProductBySlug).toHaveBeenCalled());
    expect(screen.queryByTestId("related-products")).toBeNull();
    expect(getProducts).not.toHaveBeenCalled();
  });
});

describe("See more combos opens the right kind", () => {
  it("a whole kind name wins over word matching, even with a comma in it", async () => {
    const { kindFromKeywords } = await import("@/lib/combos");
    expect(kindFromKeywords(["Barbershop", "Shop"], "Shop")).toBe("Shop");
    expect(kindFromKeywords(["Cafés, bakeries", "Bakeries only"], "Cafés, bakeries")).toBe("Cafés, bakeries");
    expect(kindFromKeywords(["Supermarket and retail shop", "Farm"], "shop,farm")).toBe("Supermarket and retail shop");
  });
});
