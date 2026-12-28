import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const ids = vi.hoisted(() => ({
  product: "11111111-1111-1111-1111-111111111111",
  tier: "22222222-2222-2222-2222-222222222222",
}));
const apiFetch = vi.hoisted(() => vi.fn((..._a: any[]) => Promise.resolve({ status: 204 })));
vi.mock("@/config/api", async (real) => ({ ...(await real<object>()), apiFetch }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/RewardDeliveryBanners", () => ({ RewardDeliveryBanners: () => null, REWARD_BANNER_SPACER_CLASS: "" }));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/LidSuggestions", () => ({ LidSuggestions: () => null }));
vi.mock("@/components/combos/ComboSwapControl", () => ({ ComboSwapControl: () => null }));
vi.mock("@/components/combos/AlsoInACombo", () => ({ AlsoInACombo: () => null }));
vi.mock("@/components/ProductReviews", () => ({ ProductReviews: () => null }));
vi.mock("@/components/ConfiguratorModal", () => ({ ConfiguratorModal: () => null }));
vi.mock("@/contexts/EnquiryContext", () => ({ useEnquiry: () => ({ openEnquiry: vi.fn() }) }));
vi.mock("@/contexts/WishlistContext", () => ({ useWishlist: () => ({ has: () => false, toggle: vi.fn() }) }));
vi.mock("@/services/reviewStore", () => ({ reviewStore: { listForProduct: vi.fn(async () => ({ summary: { count: 0, average: 0 } })) } }));
vi.mock("@/services/api", () => ({
  api: {
    getRecommended: vi.fn(async () => []),
    getProductBySlug: vi.fn(async () => ({
      id: ids.product, slug: "cup", name: "Cup", moq: 100, basePrice: 0, sizes: [], imageUrls: [], description: "", category: "Cups",
      stockStatus: "OUT_OF_STOCK", unitsInStock: 0, individualSalesEnabled: false,
      pricingTiers: [{ id: ids.tier, collectionName: "Carton", quantity: 300, pricePerUnit: 10, collectionPrice: 3000 }],
    })),
  },
}));
const cart = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cart.value, useOptionalCart: () => null }));
vi.mock("@/services/comboApi", () => ({
  comboApi: {
    detail: vi.fn(async () => ({
      combo: { id: "c1", slug: "cafe", name: "Cafe starter", kind: null, size: "SMALL", pictureUrl: null, price: 900, startingNormalTotal: 1000, percent: 10, saving: 100, version: 1, inStock: true },
      description: null, startsAt: null, endsAt: null, rules: [],
      items: [{ comboItemId: "i1", productId: "p1", productName: "Lid", imageUrl: null, packQuantity: 1, packName: null, quantity: 1, unitPrice: 150, lineTotal: 150, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] }],
    })),
    price: vi.fn(async () => ({ comboVersion: 1, result: { normalTotal: 1000, percent: 10, saving: 100, discount: 100, totalToPay: 900, sellable: true, lines: [], unavailableProducts: [] } })),
  },
}));

import CartPage from "./cart";
import ComboDetailPage from "./combos.$slug";
import ProductDetail from "./products.$slug";
import { trackedWhatsAppHref } from "@/lib/whatsappRef";

const about = () => {
  apiFetch.mockClear();
  trackedWhatsAppHref("https://wa.me/254700000000?text=Hi");
  return (apiFetch.mock.calls[0][1] as any).json.about;
};

beforeEach(() => {
  cart.value = {
    items: [], combos: [], comboTotal: 0, cartTotal: 0, cartLoading: false, storeCartSynced: true, storeCartFailed: false,
    refreshCart: vi.fn(async () => {}), addCombo: vi.fn(), addItem: vi.fn(),
  };
});
afterEach(cleanup);

const at = (url: string, path: string, el: React.ReactNode) => {
  window.history.pushState({}, "", url);
  return render(<MemoryRouter initialEntries={[url]}><Routes><Route path={path} element={el} /></Routes></MemoryRouter>);
};

describe("what a tap on each page is about", () => {
  it("cart: every item and combo with its lines, ids and amounts only", () => {
    cart.value.items = [{ id: "a", productId: ids.product, productName: "Cup", quantity: 2, tierId: ids.tier, collectionName: "Carton", collectionQuantity: 300, lineTotal: 6000, size: "" }];
    cart.value.combos = [{ id: "g", slug: "cafe", name: "Cafe", lines: [{ id: "l", productId: "p1", productName: "Lid", quantity: 3, packQuantity: 1, lineTotal: 10, comboItemId: "i1", primaryImageUrl: "" }], result: null, available: true, leftOut: [] }];
    at("/cart", "/cart", <CartPage />);
    expect(about()).toEqual({
      source: "CART",
      items: [{ productId: ids.product, tierId: ids.tier, packQuantity: 300, quantity: 2 }],
      combos: [{ slug: "cafe", lines: [{ comboItemId: "i1", productId: "p1", packQuantity: 1, quantity: 3 }] }],
    });
  });

  it("product that cannot be ordered: the product, its only pack and the least amount", async () => {
    at("/products/cup", "/products/:slug", <ProductDetail />);
    await screen.findByText("Enquire on WhatsApp");
    expect(about()).toEqual({ source: "PRODUCT", items: [{ productId: ids.product, tierId: ids.tier, packQuantity: 300, quantity: 1 }] });
  });

  it("combo: the slug, and the lines once the customer changes them", async () => {
    at("/combos/cafe", "/combos/:slug", <ComboDetailPage />);
    await waitFor(() => screen.getByTestId("combo-inside"));
    expect(about()).toEqual({ source: "COMBO", combos: [{ slug: "cafe" }] });
    const change = await screen.findByTestId("change-items");
    if (change.getAttribute("aria-expanded") !== "true") fireEvent.click(change);
    fireEvent.click(screen.getByLabelText("One more Lid"));
    expect(about()).toEqual({ source: "COMBO", combos: [{ slug: "cafe", lines: [{ comboItemId: "i1", productId: "p1", packQuantity: 1, quantity: 2 }] }] });
  });
});
