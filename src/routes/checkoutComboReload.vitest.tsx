import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const cart = vi.hoisted(() => ({ value: {} as Record<string, unknown>, refresh: vi.fn(async () => {}) }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cart.value }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null, isAuthenticated: false, loading: false }) }));

import CheckoutModal from "./checkout";

beforeEach(() => {
  cart.refresh.mockClear();
  // nothing but the calls this page makes on its own: none of them may reach a real store
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  cart.value = {
    items: [], combos: [], comboTotal: 0, promoEligibleSubtotal: 0, pointsEligibleAmount: 0, cartTotal: 0,
    clearCart: vi.fn(), refreshCart: cart.refresh, storeCartSynced: true, storeCartFailed: false,
  };
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const open = () => render(
  <MemoryRouter initialEntries={["/checkout"]}>
    <Routes><Route path="/checkout" element={<CheckoutModal />} /><Route path="/cart" element={<p>cart page</p>} /></Routes>
  </MemoryRouter>,
);

describe("reloading checkout with only a combo in the cart", () => {
  it("waits for the store instead of sending the customer to an empty cart", () => {
    cart.value.storeCartSynced = false;
    open();
    expect(screen.getByTestId("checkout-loading")).toBeTruthy();
    expect(screen.queryByText("cart page")).toBeNull();
  });

  it("offers Try again when the cart could not be read", () => {
    cart.value.storeCartFailed = true;
    open();
    expect(screen.getByTestId("checkout-load-failed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(cart.refresh).toHaveBeenCalled();
    expect(screen.queryByText("cart page")).toBeNull();
  });

  it("still goes back to the cart when it is really empty", () => {
    open();
    expect(screen.getByText("cart page")).toBeTruthy();
  });

  it("counts the checkout for ads, with the combo's products and total", async () => {
    window.dataLayer = [];
    cart.value.combos = [{
      id: "g1", name: "Coffee Combo", lines: [
        { id: "l1", productId: "p1", productName: "Cup", quantity: 2, packQuantity: 50, lineTotal: 500 },
        { id: "l2", productId: "p2", productName: "Straw", quantity: 3, packQuantity: 1, lineTotal: 30 },
      ],
    }];
    cart.value.cartTotal = 480;
    open();
    const begun = () => (window.dataLayer as { event?: string; ecommerce?: unknown }[]).filter((e) => e.event === "begin_checkout");
    // Counted once the store has confirmed the cart, and only once.
    await waitFor(() => expect(begun()).toHaveLength(1));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const sent = begun();
    expect(sent).toHaveLength(1);
    expect(sent[0].ecommerce).toMatchObject({
      value: 480,
      items: [{ item_id: "p1", price: 5, quantity: 100 }, { item_id: "p2", price: 10, quantity: 3 }],
    });
  });
});
