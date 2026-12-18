import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
const m = vi.hoisted(() => ({ cart: {} as any, status: vi.fn(), place: vi.fn(), stk: vi.fn(), clear: vi.fn() }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => m.cart }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ authChecked: true, isAuthenticated: false, user: null }),
  authFetch: vi.fn(),
}));
vi.mock("@/services/orderStore", () => ({
  orderStore: { getPaymentStatus: m.status, placeOrder: m.place, startMpesaStk: m.stk },
}));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/RewardDeliveryBanners", () => ({
  RewardDeliveryBanners: () => null,
  REWARD_BANNER_SPACER_CLASS: "",
}));
vi.mock("@/components/CheckoutCouponUnlock", () => ({ CheckoutCouponUnlock: () => null }));
vi.mock("@/components/CheckoutFeedbackCards", () => ({ PaymentFailedFeedback: () => null }));
vi.mock("@/components/AddressAutocompleteInput", () => ({ AddressAutocompleteInput: () => null }));
import Checkout from "./checkout";

const KEY = "mpk_pending_checkout_v1";
const Where = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
};
function seed() {
  localStorage.setItem(
    KEY,
    JSON.stringify({ orderId: "o1", orderRef: "REF1", checkoutKey: "ck1", total: 1000, fulfillment: "PICKUP", savedAt: Date.now() }),
  );
}
function mount() {
  render(
    <MemoryRouter initialEntries={["/checkout"]}>
      <Routes>
        <Route path="/checkout" element={<Checkout />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
  sessionStorage.clear();
  m.cart = {
    items: [], combos: [], comboTotal: 0, cartTotal: 0, promoEligibleSubtotal: 0, pointsEligibleAmount: 0,
    storeCartSynced: true, refreshCart: async () => {}, clearCart: m.clear,
  };
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

// KNOWN BUG: after navigating to /order-confirmation the finally{setResuming(false)} lets the empty-cart
// effect redirect to /cart. it.fails documents it; change to it() once checkout.tsx is fixed.
it("SUCCESS goes to confirmation and clears the record", async () => {
  seed();
  m.status.mockResolvedValue({ status: "SUCCESS" });
  mount();
  await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/order-confirmation?ref=REF1"));
  expect(m.status).toHaveBeenCalledWith("o1");
  expect(localStorage.getItem(KEY)).toBeNull();
  expect(m.clear).toHaveBeenCalled();
});

it("CLOSED_ORDER_PAID shows cancelled-but-paid, no retry", async () => {
  seed();
  m.status.mockResolvedValue({ status: "CLOSED_ORDER_PAID" });
  mount();
  await screen.findByText("Payment received, order cancelled");
  expect(screen.queryByText(/^Try again$/)).toBeNull();
  expect(screen.queryByTestId("where")).toBeNull();
  expect(localStorage.getItem(KEY)).toBeNull();
});

it("FAILED shows retry and cancel-and-edit, keeps the record", async () => {
  seed();
  m.status.mockResolvedValue({ status: "FAILED" });
  mount();
  await screen.findByText("Payment failed");
  expect(screen.getByText(/^Try again$/)).toBeTruthy();
  expect(screen.getByText(/Cancel unpaid order and edit/)).toBeTruthy();
  expect(screen.queryByTestId("where")).toBeNull();
  expect(localStorage.getItem(KEY)).not.toBeNull();
});

it("FAILED with orderClosed offers only Get my cart back", async () => {
  seed();
  m.status.mockResolvedValue({ status: "FAILED", orderClosed: true });
  mount();
  await screen.findByText("Payment failed");
  expect(screen.queryByText(/^Try again$/)).toBeNull();
  expect(screen.getByRole("button", { name: /Get my cart back/ })).toBeTruthy();
  expect(screen.queryByTestId("where")).toBeNull();
});

it("PROCESSING shows the waiting screen and does not redirect", async () => {
  seed();
  m.status.mockResolvedValue({ status: "PROCESSING" });
  mount();
  await screen.findByText(/Waiting for confirmation/);
  expect(screen.queryByTestId("where")).toBeNull();
  expect(screen.queryByText("Payment failed")).toBeNull();
});

it("no pending record with an empty cart redirects to /cart", async () => {
  mount();
  await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/cart"));
  expect(m.status).not.toHaveBeenCalled();
});
