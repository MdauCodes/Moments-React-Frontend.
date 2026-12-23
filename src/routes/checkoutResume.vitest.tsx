import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
const m = vi.hoisted(() => ({
  cart: {} as any, status: vi.fn(), place: vi.fn(), stk: vi.fn(), clear: vi.fn(), refresh: vi.fn(async () => {}),
  auth: { authChecked: true, isAuthenticated: false, user: null as null | { id: string; firstName: string; lastName: string; email: string } },
}));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => m.cart }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => m.auth,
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
import { readPendingCheckouts, saveCheckoutDraft, savePendingCheckout, viewerOf } from "@/lib/checkoutResume";

const SESSION = "s1";
const GUEST = viewerOf(null, SESSION).owner;
const userA = { id: "A", firstName: "", lastName: "", email: "" };
const userB = { id: "B", firstName: "", lastName: "", email: "" };
const Where = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
};
function seed(orderId = "o1", owner = GUEST) {
  savePendingCheckout({ orderId, orderRef: "REF-" + orderId, checkoutKey: "ck-" + orderId, total: 1000, fulfillment: "PICKUP", owner });
}
const ui = () => (
  <MemoryRouter initialEntries={["/checkout"]}>
    <Routes>
      <Route path="/checkout" element={<Checkout />} />
      <Route path="*" element={<Where />} />
    </Routes>
  </MemoryRouter>
);
const mount = () => render(ui());
const ids = () => readPendingCheckouts().map((p) => p.orderId).sort();

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("mpk_session_id", SESSION);
  m.auth = { authChecked: true, isAuthenticated: false, user: null };
  m.cart = {
    items: [{ id: "l1", productId: "p1", productName: "Box", quantity: 1, unitPrice: 100, lineTotal: 100 }],
    combos: [], comboTotal: 0, cartTotal: 100, promoEligibleSubtotal: 100, pointsEligibleAmount: 100,
    storeCartSynced: true, refreshCart: m.refresh, clearCart: m.clear,
  };
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});
const emptyCart = () => { m.cart = { ...m.cart, items: [], cartTotal: 0 }; };

it("SUCCESS goes to confirmation and clears only that order", async () => {
  emptyCart();
  seed("o1");
  seed("other", "someone-else");
  m.status.mockResolvedValue({ status: "SUCCESS" });
  mount();
  await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/order-confirmation?ref=REF-o1"));
  expect(m.status).toHaveBeenCalledWith("o1");
  expect(ids()).toEqual(["other"]);
  // The store cart may already hold a newer cart (another device): it is refreshed, never emptied.
  expect(m.clear).not.toHaveBeenCalled();
  expect(m.refresh).toHaveBeenCalled();
});

it("CLOSED_ORDER_PAID shows cancelled-but-paid, no retry", async () => {
  emptyCart();
  seed();
  m.status.mockResolvedValue({ status: "CLOSED_ORDER_PAID" });
  mount();
  await screen.findByText("Payment received, order cancelled");
  expect(screen.queryByText(/^Try again$/)).toBeNull();
  expect(screen.queryByTestId("where")).toBeNull();
  expect(ids()).toEqual([]);
});

it("FAILED shows retry and cancel-and-edit, keeps the record", async () => {
  emptyCart();
  seed();
  m.status.mockResolvedValue({ status: "FAILED" });
  mount();
  await screen.findByText("Payment failed");
  expect(screen.getByText(/^Try again$/)).toBeTruthy();
  expect(screen.getByText(/Cancel unpaid order and edit/)).toBeTruthy();
  expect(screen.queryByTestId("where")).toBeNull();
  expect(ids()).toEqual(["o1"]);
});

it("FAILED with orderClosed offers only Get my cart back", async () => {
  emptyCart();
  seed();
  m.status.mockResolvedValue({ status: "FAILED", orderClosed: true });
  mount();
  await screen.findByText("Payment failed");
  expect(screen.queryByText(/^Try again$/)).toBeNull();
  expect(screen.getByRole("button", { name: /Get my cart back/ })).toBeTruthy();
  expect(screen.queryByTestId("where")).toBeNull();
});

it("an attempt M-Pesa never answered (store says FAILED, NO_ANSWER) offers retry and keeps the record", async () => {
  emptyCart();
  seed();
  m.status.mockResolvedValue({ status: "FAILED", failureReason: "NO_ANSWER", message: "M-Pesa never confirmed this payment." });
  mount();
  await screen.findByText("Payment failed");
  expect(screen.getByText(/^Try again$/)).toBeTruthy();
  expect(ids()).toEqual(["o1"]);
});

it("PROCESSING shows the waiting screen and does not redirect", async () => {
  emptyCart();
  seed();
  m.status.mockResolvedValue({ status: "PROCESSING" });
  mount();
  await screen.findByText(/Waiting for confirmation/);
  expect(screen.queryByTestId("where")).toBeNull();
  expect(screen.queryByText("Payment failed")).toBeNull();
});

it("no pending record with an empty cart redirects to /cart", async () => {
  emptyCart();
  mount();
  await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/cart"));
  expect(m.status).not.toHaveBeenCalled();
});

// ---- re-audit: accounts, personal details, several orders

it("B never sees A's half filled form in the same tab", async () => {
  saveCheckoutDraft({ owner: "A", name: "Demo A", email: "a@example.test" });
  m.auth = { ...m.auth, isAuthenticated: true, user: userB };
  mount();
  const name = (await screen.findByPlaceholderText("Jane Wanjiru")) as HTMLInputElement;
  expect(name.value).not.toBe("Demo A");
  expect(sessionStorage.getItem("mpk_checkout_draft_v2") ?? "").not.toContain("Demo A");
});

// A signed-in shopper's name and email come from the account, so the town (kept only in the draft) is the witness.
const draftText = () => sessionStorage.getItem("mpk_checkout_draft_v2") ?? "";
it("A gets their own form back", async () => {
  saveCheckoutDraft({ owner: "A", city: "Town of A" });
  m.auth = { ...m.auth, isAuthenticated: true, user: userA };
  mount();
  await screen.findByPlaceholderText("Jane Wanjiru");
  await waitFor(() => expect(draftText()).toContain("Town of A"));
});

it("a guest's form follows them into signing in on the same session", async () => {
  saveCheckoutDraft({ owner: GUEST, city: "Guest town" });
  m.auth = { ...m.auth, isAuthenticated: true, user: userA };
  mount();
  await screen.findByPlaceholderText("Jane Wanjiru");
  await waitFor(() => expect(draftText()).toContain("Guest town"));
});

it("a guest of another session does not get it", async () => {
  saveCheckoutDraft({ owner: "guest:other-session", city: "Other town" });
  mount();
  await screen.findByPlaceholderText("Jane Wanjiru");
  await waitFor(() => expect(draftText()).not.toContain("Other town"));
});

it("B does not get A's waiting order; A's stays stored", async () => {
  emptyCart();
  seed("a1", "A");
  m.auth = { ...m.auth, isAuthenticated: true, user: userB };
  mount();
  await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/cart"));
  expect(m.status).not.toHaveBeenCalled();
  expect(ids()).toEqual(["a1"]);
});

it("signing out while the status answer is on its way: the answer is ignored and the page is left", async () => {
  emptyCart();
  seed("a1", "A");
  m.auth = { ...m.auth, isAuthenticated: true, user: userA };
  let answer!: (v: unknown) => void;
  m.status.mockReturnValue(new Promise((r) => { answer = r; }));
  const view = mount();
  await waitFor(() => expect(m.status).toHaveBeenCalledWith("a1"));
  m.auth = { authChecked: true, isAuthenticated: false, user: null };
  view.rerender(ui());
  await act(async () => { answer({ status: "FAILED" }); });
  await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/cart"));
  expect(screen.queryByText("Payment failed")).toBeNull();
  expect(ids()).toEqual(["a1"]);
});

it("a guest's waiting order is not shown to an account that signs in later on the same browser", async () => {
  emptyCart();
  seed("g1", GUEST);
  m.auth = { ...m.auth, isAuthenticated: true, user: userB };
  mount();
  await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/cart"));
  expect(m.status).not.toHaveBeenCalled();
  expect(ids()).toEqual(["g1"]);
});
