import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/RewardDeliveryBanners", () => ({ RewardDeliveryBanners: () => null, REWARD_BANNER_SPACER_CLASS: "" }));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/LidSuggestions", () => ({ LidSuggestions: () => null }));
vi.mock("@/components/combos/ComboSwapControl", () => ({
  ComboSwapControl: ({ onPick }: { onPick: (to: { productId: string; packQuantity: number | null }) => void }) => (
    <>
      <button type="button" data-testid="pick-carton" onClick={() => onPick({ productId: "p2", packQuantity: 100 })}>carton</button>
      <button type="button" data-testid="pick-single" onClick={() => onPick({ productId: "p2", packQuantity: 1 })}>single</button>
    </>
  ),
}));
vi.mock("@/services/comboApi", () => ({ comboApi: { detail: vi.fn(async () => { throw new Error("none"); }) } }));

const cart = vi.hoisted(() => ({
  value: {} as Record<string, unknown>,
  replace: vi.fn(async () => ({ ok: true })),
  refresh: vi.fn(async () => {}),
}));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cart.value }));

const group = (packQuantity: number, quantity: number) => ({
  id: "g1", comboId: "c1", slug: "cafe", name: "Cafe starter", pictureUrl: null, revision: 1, comboVersion: 1, offerChanged: false,
  available: true, unavailableReason: null, unavailableMessage: null, leftOut: [], result: { sellable: true, normalTotal: 1000, percent: 10, saving: 100, totalToPay: 900 },
  lines: [{ id: "l1", productId: "p1", productName: "Cup", primaryImageUrl: "", quantity, packQuantity, lineTotal: 900, comboItemId: "i1", purchasable: true }],
});

import CartPage from "./cart";

beforeEach(() => {
  cart.replace.mockClear();
  cart.refresh.mockClear();
  cart.value = {
    items: [], combos: [], comboTotal: 0, cartTotal: 0, cartLoading: false, storeCartSynced: true, storeCartFailed: false,
    refreshCart: cart.refresh, replaceComboLines: cart.replace, removeCombo: vi.fn(), updateQuantity: vi.fn(), removeItem: vi.fn(),
  };
});
afterEach(cleanup);

const page = () => render(<MemoryRouter><CartPage /></MemoryRouter>);

describe("cart before the store has answered", () => {
  it("does not say the cart is empty while the store has not answered", () => {
    cart.value.storeCartSynced = false;
    page();
    expect(screen.queryByText("Your cart is empty")).toBeNull();
  });

  it("says the cart could not load, with Try again, when the first read failed", () => {
    cart.value.storeCartFailed = true;
    page();
    expect(screen.getByTestId("cart-load-failed").textContent).toContain("We could not load your cart. Check your connection and try again.");
    expect(screen.queryByText("Your cart is empty")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(cart.refresh).toHaveBeenCalled();
  });

  it("still says empty when the store answered and there is nothing", () => {
    page();
    expect(screen.getByText("Your cart is empty")).toBeTruthy();
  });
});

describe("swap in the cart keeps the amount in pieces", () => {
  it("2 packs of 100 swapped to singles become 200 singles", async () => {
    cart.value.combos = [group(100, 2)];
    page();
    fireEvent.click(screen.getByTestId("pick-single"));
    await waitFor(() => expect(cart.replace).toHaveBeenCalled());
    expect(cart.replace).toHaveBeenCalledWith("g1", [{ comboItemId: "i1", productId: "p2", packQuantity: 1, quantity: 200 }]);
  });

  it("the same pack size keeps its quantity", async () => {
    cart.value.combos = [group(100, 2)];
    page();
    fireEvent.click(screen.getByTestId("pick-carton"));
    await waitFor(() => expect(cart.replace).toHaveBeenCalled());
    expect(cart.replace).toHaveBeenCalledWith("g1", [{ comboItemId: "i1", productId: "p2", packQuantity: 100, quantity: 2 }]);
  });
});

describe("WhatsApp message", () => {
  it("lists the combo with its total and products, numbered after the products", () => {
    cart.value.items = [{ id: "a", productId: "x", productName: "Box", quantity: 3, size: "M", material: "Kraft", finish: "Matte", lineTotal: 300, unitPrice: 100 }];
    cart.value.combos = [group(1, 4)];
    cart.value.cartTotal = 1200;
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    page();
    fireEvent.click(screen.getByRole("button", { name: /whatsapp/i }));
    const text = decodeURIComponent(String(open.mock.calls[0][0]).split("text=")[1]);
    expect(text).toContain("1. Box");
    expect(text).toContain("2. Combo Cafe starter, total to pay");
    expect(text).toContain("Cup, Qty 4");
    open.mockRestore();
  });
});
