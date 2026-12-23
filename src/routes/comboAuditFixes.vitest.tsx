import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/combos/ComboSwapControl", () => ({ ComboSwapControl: () => null }));
vi.mock("@/components/RewardDeliveryBanners", () => ({ RewardDeliveryBanners: () => null, REWARD_BANNER_SPACER_CLASS: "" }));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/LidSuggestions", () => ({ LidSuggestions: () => null }));

const api = vi.hoisted(() => ({
  detail: vi.fn(), price: vi.fn(), list: vi.fn(),
  cartAdd: vi.fn(), cartReplace: vi.fn(), cartRemove: vi.fn(),
}));
vi.mock("@/services/comboApi", async (orig) => ({ ...(await orig<typeof import("@/services/comboApi")>()), comboApi: api }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ authChecked: true, isAuthenticated: false, user: null }), getAccessToken: () => null }));
vi.mock("@/services/refundStore", async (orig) => ({ ...(await orig<typeof import("@/services/refundStore")>()), refundStore: { getForOrder: async () => null } }));
vi.mock("@/services/orderReviewStore", () => ({ orderReviewStore: { get: async () => null, getForOrder: async () => null, submit: vi.fn() } }));
vi.mock("@/config/api", async (orig) => ({ ...(await orig<typeof import("@/config/api")>()), apiFetch: vi.fn(async () => new Response("{}", { status: 404 })) }));

const cartState = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
}));
vi.mock("@/contexts/CartContext", async (orig) => {
  const real = await orig<typeof import("@/contexts/CartContext")>();
  return { ...real, useCart: () => (Object.keys(cartState.value).length ? cartState.value : real.useCart()) };
});

import { ComboApiError } from "@/services/comboApi";
import ComboDetailPage from "./combos.$slug";
import CartPage from "./cart";
import OrderPage from "./account.orders.$reference";
import { AlsoInACombo } from "@/components/combos/AlsoInACombo";
import { CartProvider, useCart } from "@/contexts/CartContext";
import { combosWithProduct, orderSavings, type ComboCard } from "@/lib/combos";

const card = (over: Partial<ComboCard> = {}): ComboCard => ({ id: "c1", slug: "cafe", name: "Cafe starter", kind: null, size: "SMALL", pictureUrl: null, price: 900, saving: 100, percent: 10, version: 1, inStock: true, ...over });

const stubCart = () => ({ addCombo: vi.fn(), items: [], combos: [], addItem: vi.fn(), refreshCart: vi.fn() });
beforeEach(() => { cartState.value = stubCart(); api.list.mockResolvedValue([card({ id: "c2", slug: "other", name: "Other combo" })]); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function AllCombosStub() { const l = useLocation(); return <p data-testid="all-combos">{l.pathname}|{(l.state as { goneCombo?: string } | null)?.goneCombo ?? ""}</p>; }
function openCombo(slug = "cafe") {
  return render(<MemoryRouter initialEntries={[`/combos/${slug}`]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /><Route path="/combos" element={<AllCombosStub />} /></Routes></MemoryRouter>);
}

describe("phone Add to cart bar on a changeable combo", () => {
  it("sits above the bottom menu, not behind it", async () => {
    cartState.value = { addCombo: vi.fn(), replaceComboLines: vi.fn(), cartId: null, combos: [] };
    api.detail.mockResolvedValue({
      combo: { ...card(), editable: true, lowestValue: 800, fromValue: 800 }, description: null, startsAt: null, endsAt: null, rules: [],
      items: [
        { comboItemId: "i1", productId: "p1", productName: "Cup", imageUrl: null, packQuantity: 1, packName: null, quantity: 2, unitPrice: 300, lineTotal: 600, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
        { comboItemId: "i2", productId: "p2", productName: "Lid", imageUrl: null, packQuantity: 1, packName: null, quantity: 1, unitPrice: 300, lineTotal: 300, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
      ],
    });
    api.price.mockResolvedValue({ result: { sellable: true, lines: [], unavailableProducts: [] }, answer: null });
    openCombo();
    const bar = await screen.findByTestId("sticky-bar");
    expect(bar.getAttribute("style")).toContain("var(--bottom-nav-height");
    expect(screen.getByTestId("add-to-cart-bar")).toBeTruthy();
  });
});

describe("combo opened by a link that has ended", () => {
  it("sends the customer to all combos, saying the combo has ended", async () => {
    api.detail.mockRejectedValue(new ComboApiError(410, "This combo has ended", { comboStatus: "ENDED", code: "COMBO_ENDED" }));
    openCombo("old");
    expect((await screen.findByTestId("all-combos")).textContent).toBe("/combos|ENDED");
    expect(screen.queryByText(/not found/i)).toBeNull();
  });

  it("an older store's 404 'Combo not found: slug' also goes to all combos, never showing the raw words", async () => {
    api.detail.mockRejectedValue(new ComboApiError(404, "Combo not found: old"));
    openCombo("old");
    expect((await screen.findByTestId("all-combos")).textContent).toBe("/combos|MISSING");
    expect(document.body.textContent).not.toContain("Combo not found");
  });

  it("a busy store does not send the customer away: it offers Try again", async () => {
    api.detail.mockRejectedValue(new ComboApiError(503, "Busy"));
    openCombo("old");
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByTestId("all-combos")).toBeNull();
  });
});

describe("cart combo line", () => {
  it("the remove button on a combo says Remove combo, with words", () => {
    cartState.value = {
      items: [], comboTotal: 100, cartTotal: 100, cartLoading: false, refreshCart: () => {}, replaceComboLines: () => {}, removeCombo: () => {}, updateQuantity: () => {}, removeItem: () => {},
      combos: [{ id: "g1", comboId: "c1", slug: "cafe", name: "Cafe starter", pictureUrl: null, revision: 1, comboVersion: 1, offerChanged: false, available: true, unavailableReason: null, unavailableMessage: null, leftOut: [], result: null,
        lines: [{ id: "l1", productId: "p1", productName: "Cup", primaryImageUrl: "", quantity: 1, lineTotal: 100, comboItemId: "i1", purchasable: true }] }],
    };
    render(<MemoryRouter><CartPage /></MemoryRouter>);
    const btn = screen.getByRole("button", { name: "Remove Cafe starter" });
    expect(btn.textContent).toContain("Remove combo");
    const kicker = screen.getByText("Combo", { selector: "p" });
    expect(kicker.className).not.toContain("uppercase");
  });
});

describe("add combo then swap", () => {
  function Probe({ onReady }: { onReady: (c: ReturnType<typeof useCart>) => void }) { const c = useCart(); onReady(c); return null; }
  const lines = [{ comboItemId: "i1", productId: "p9", packQuantity: 1, quantity: 1 }];
  const serverCart = { items: [], comboTotal: 100, cartTotal: 100, promoEligibleSubtotal: 0, combos: [{ id: "g1", comboId: "c1", slug: "cafe", name: "Cafe", revision: 1, comboVersion: 1, available: true, lines: [{ id: "l1", productId: "p1", productName: "Cup", quantity: 1, lineTotal: 100, comboItemId: "i1" }] }] };

  it("takes the combo out again when the swap does not save, and says it was not added", async () => {
    api.cartAdd.mockResolvedValue(serverCart);
    api.cartReplace.mockRejectedValue(new Error("boom"));
    api.cartRemove.mockResolvedValue({ items: [], combos: [], comboTotal: 0, cartTotal: 0 });
    cartState.value = {};
    let ctx!: ReturnType<typeof useCart>;
    render(<CartProvider><Probe onReady={(c) => { ctx = c; }} /></CartProvider>);
    let out!: Awaited<ReturnType<typeof ctx.addCombo>>;
    await act(async () => { out = await ctx.addCombo("cafe", lines); });
    expect(api.cartRemove).toHaveBeenCalledWith("g1");
    expect(out.ok).toBe(false);
    expect(out.message).toContain("was not added");
  });

  it("when it cannot be taken out either, it says the combo is in the cart and the swap did not save", async () => {
    api.cartAdd.mockResolvedValue(serverCart);
    api.cartReplace.mockRejectedValue(new Error("boom"));
    api.cartRemove.mockRejectedValue(new Error("boom"));
    cartState.value = {};
    let ctx!: ReturnType<typeof useCart>;
    render(<CartProvider><Probe onReady={(c) => { ctx = c; }} /></CartProvider>);
    let out!: Awaited<ReturnType<typeof ctx.addCombo>>;
    await act(async () => { out = await ctx.addCombo("cafe", lines); });
    expect(out.ok).toBe(true);
    expect(out.note).toBe("Combo added; the swap did not save, change it in your cart.");
  });
});

describe("Also in a combo on the product page", () => {
  const withItems = (over: Partial<ComboCard>) => card({ itemsPreview: [{ name: "Cup", packName: null, quantity: 1, replacementCount: 0, productId: "p1" }], ...over });

  it("lists live combos holding the product with price, saving and a See the combo button", async () => {
    api.list.mockResolvedValue([withItems({}), card({ id: "x", slug: "none", name: "No cup", itemsPreview: [{ name: "Lid", packName: null, quantity: 1, replacementCount: 0, productId: "p2" }] })]);
    render(<MemoryRouter><AlsoInACombo productId="p1" /></MemoryRouter>);
    const cards = await screen.findAllByTestId("also-combo-card");
    expect(cards).toHaveLength(1);
    expect(cards[0].textContent).toContain("Cafe starter");
    expect(cards[0].textContent).toContain("KSh 900");
    expect(cards[0].textContent).toContain("Save KSh 100");
    expect(screen.getByRole("link", { name: "See the combo" }).getAttribute("href")).toBe("/combos/cafe");
    expect(screen.getByRole("heading", { name: "Also in a combo" })).toBeTruthy();
  });

  it("shows nothing when no combo holds the product", async () => {
    api.list.mockResolvedValue([withItems({})]);
    const { container } = render(<MemoryRouter><AlsoInACombo productId="zzz" /></MemoryRouter>);
    await waitFor(() => expect(api.list).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
  });

  it("matches by slug too and ignores combos that cannot be bought now", () => {
    const a = card({ itemsPreview: [{ name: "Cup", packName: null, quantity: 1, replacementCount: 0, productSlug: "cup" }] });
    const b = card({ id: "b", price: undefined, itemsPreview: a.itemsPreview });
    expect(combosWithProduct([a, b], "p1", "cup").map((c) => c.id)).toEqual(["c1"]);
  });
});

describe("customer order page with a combo", () => {
  it("groups combo lines under the combo name, and lines, saving and total add up", () => {
    const sav = orderSavings({ subtotal: 300, shippingFee: 0, total: 270, discount: 30 }, [{ orderComboId: "oc1" }, { orderComboId: "oc1" }, {}]);
    expect(sav).toMatchObject({ comboSaving: 0, other: 30 });
    expect(orderSavings({ subtotal: 300, shippingFee: 0, total: 260, discount: 40, promoCode: "X" }, [{ orderComboId: "oc1" }]).other).toBe(40);
    expect(orderSavings({ subtotal: 300, shippingFee: 0, total: 260, discount: 40, comboSaving: 30 }, [{ orderComboId: "oc1" }])).toMatchObject({ comboSaving: 30, other: 10 });
    expect(orderSavings({ subtotal: 300, shippingFee: 0, total: 300, discount: 0 }, [{ orderComboId: "oc1" }]).comboSaving).toBe(0);
  });

  it("renders the grouped lines and a Combo saving row", async () => {
    const order = {
      id: "o1", reference: "R1", status: "PENDING_PAYMENT", paymentStatus: "PENDING", paymentMethod: "MPESA", customerName: "A", customerEmail: "a@b.c", customerPhone: "07", shippingAddress: "x", city: "y",
      subtotal: 300, shippingFee: 0, discount: 30, comboSaving: 30, total: 270, currency: "KES", createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z",
      items: [
        { productId: "a", productName: "Cup", primaryImageUrl: "", size: "", material: "", finish: "", quantity: 1, unitPrice: 100, lineTotal: 100, orderComboId: "oc1", comboName: "Cafe starter" },
        { productId: "b", productName: "Lid", primaryImageUrl: "", size: "", material: "", finish: "", quantity: 1, unitPrice: 50, lineTotal: 50, orderComboId: "oc1", comboName: "Cafe starter" },
        { productId: "c", productName: "Straw", primaryImageUrl: "", size: "", material: "", finish: "", quantity: 1, unitPrice: 150, lineTotal: 150 },
      ],
    };
    const { orderStore } = await import("@/services/orderStore");
    vi.spyOn(orderStore, "getMine").mockResolvedValue({ order, source: "live" } as never);
    render(<MemoryRouter initialEntries={["/account/orders/R1"]}><Routes><Route path="/account/orders/:reference" element={<OrderPage />} /></Routes></MemoryRouter>);
    const group = await screen.findByTestId("order-combo");
    expect(group.textContent).toContain("Cafe starter");
    expect(group.textContent).toContain("Cup");
    expect(group.textContent).toContain("Lid");
    expect(screen.getByTestId("order-combo-saving").textContent).toContain("30");
  });
});
