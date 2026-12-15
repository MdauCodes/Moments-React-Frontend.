import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
});
