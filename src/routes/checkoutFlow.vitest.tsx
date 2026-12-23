import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
const m = vi.hoisted(() => ({
  cart: {} as any,
  place: vi.fn(),
  status: vi.fn(),
  stk: vi.fn(),
  promo: vi.fn(),
  mode: "UPFRONT",
  base: 0,
}));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => m.cart }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ authChecked: true, isAuthenticated: false, user: null }),
  authFetch: (...args: any[]) => m.promo(...args),
}));
vi.mock("@/services/orderStore", () => ({
  orderStore: { getPaymentStatus: m.status, placeOrder: m.place, startMpesaStk: m.stk },
}));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/RewardDeliveryBanners", () => ({
  RewardDeliveryBanners: () => null,
  REWARD_BANNER_SPACER_CLASS: "",
}));
vi.mock("@/components/CheckoutCouponUnlock", () => ({
  CheckoutCouponUnlock: ({ onUnlocked }: any) => (
    <button
      onClick={() =>
        onUnlocked({ email: "a@example.com", token: "mock", codes: [], pointsBalance: 10000 })
      }
    >
      Mock verified guest
    </button>
  ),
}));
vi.mock("@/components/CheckoutFeedbackCards", () => ({ PaymentFailedFeedback: () => null }));
vi.mock("@/components/AddressAutocompleteInput", () => ({
  AddressAutocompleteInput: ({ onSelect }: any) => (
    <button
      type="button"
      onClick={() =>
        onSelect({ county: "Nairobi", description: "Westlands", latitude: -1.26, longitude: 36.8 })
      }
    >
      Mock destination
    </button>
  ),
}));
import Checkout from "./checkout";
const json = (data: any) => new Response(JSON.stringify(data), { status: 200 });
const click = (r: RegExp) => fireEvent.click(screen.getByText(r));
const type = (p: string, v: string) =>
  fireEvent.change(screen.getByPlaceholderText(p), { target: { value: v } });
const phone = "0712 345 678 or 0112 345 678";
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.clearAllMocks();
  m.mode = "UPFRONT";
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: any, req: any) => {
      const u = String(url);
      if (u.includes("delivery-coverage")) return json({ covered: true });
      if (u.includes("tumaboda/quote"))
        return json({ available: true, mode: m.mode, customerFacingFeeKes: 300 });
      if (u.includes("redeem-preview"))
        return json({
          ok: true,
          capped: true,
          pointsUsed: 2000,
          appliedDiscountKes: JSON.parse(req.body).orderTotal * 0.2,
        });
      if (u.includes("cart/reopen")) return json({});
      if (u.includes("cart/totals")) {
        const body = JSON.parse(req.body),
          promoDiscount = body.promoCode === "SAVE" ? m.cart.promoEligibleSubtotal / 10 : 0;
        const pointsDiscount = body.redeemPoints && body.couponToken === "mock" ? 200 : 0;
        return json({
          finalTotal: m.cart.cartTotal + body.deliveryFee - promoDiscount - pointsDiscount,
          promoDiscount,
          pointsDiscount,
          pointsUsed: pointsDiscount * 10,
        });
      }
      return new Response("{}", { status: 503 });
    }),
  );
  m.promo.mockImplementation(async (_: any, r: any) =>
    json({ valid: true, code: "SAVE", discountAmount: JSON.parse(r.body).subtotal / 10 }),
  );
  m.place.mockImplementation(async (p: any) => ({
    order: { id: "o", reference: "R", total: p.expectedTotal },
  }));
  m.stk.mockResolvedValue({ success: false, message: "Mock decline" });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function open(plain: number, count: number) {
  const line = {
    id: "p",
    productId: "p",
    productName: "Cup",
    quantity: 2,
    collectionQuantity: 10,
    collectionName: "Pack",
    totalUnits: 20,
    unitPrice: 50,
    lineTotal: 1000,
  };
  m.cart = {
    items: plain ? [line] : [],
    combos: Array.from({ length: count }, (_, i) => ({
      id: String(i),
      name: "Set " + i,
      available: true,
      lines: [line],
      result: { sellable: true, totalToPay: 2000, saving: 200 },
    })),
    comboTotal: count * 2000,
    cartTotal: plain + count * 2000,
    promoEligibleSubtotal: plain,
    pointsEligibleAmount: plain,
    storeCartSynced: true,
    refreshCart: async () => {},
    clearCart: vi.fn(),
  };
  render(
    <MemoryRouter>
      <Checkout />
    </MemoryRouter>,
  );
  await screen.findByPlaceholderText("Jane Wanjiru");
  type("Jane Wanjiru", "Test");
  type("you@example.com", "a@example.com");
  click(/^Continue$/);
  expect(screen.queryAllByTestId("checkout-combo")).toHaveLength(count);
  click(/^Continue$/);
}
async function payStep(delivery = false) {
  if (delivery) {
    fireEvent.click(screen.getByText(/Have It Delivered/).parentElement!.querySelector("button")!);
    click(/Mock destination/);
    await screen.findByPlaceholderText(phone);
    type(phone, "0114000000");
    await screen.findAllByText(/300/, {}, { timeout: 4000 });
  } else
    fireEvent.click(
      screen.getByText(/Pick Up at Our Shop/).parentElement!.querySelector("button")!,
    );
  fireEvent.click(document.getElementById("dpa-consent")!);
  click(/Continue to payment/);
  screen.getByText("Phone (M-Pesa)");
  await screen.findByText(/^Pay .*with M-Pesa/);
  expect(screen.queryAllByTestId("summary-combo")).toHaveLength(m.cart.combos.length);
}
it.each([
  [1000, 0],
  [0, 1],
  [0, 2],
  [1000, 2],
])("pickup plain %i combos %i", async (plain, n) => {
  await open(plain, n);
  await payStep();
  type(phone, "0712345678");
  click(/^Pay .*with M-Pesa/);
  await waitFor(() => expect(m.stk).toHaveBeenCalled());
  expect(m.place.mock.calls[0][0]).toMatchObject({
    shippingFee: 0,
    comboTotalShown: n ? n * 2000 : undefined,
  });
  expect(m.stk.mock.calls[0][3]).toBe(plain + n * 2000);
});
it.each(["UPFRONT", "POD"])("delivery %s", async (mode) => {
  m.mode = mode;
  await open(1000, 2);
  await payStep(true);
  expect((screen.getByPlaceholderText(phone) as HTMLInputElement).value).toBe("0114000000");
  type(phone, "0712345678");
  click(/^Pay .*with M-Pesa/);
  await waitFor(() => expect(m.stk).toHaveBeenCalled());
  expect(m.place.mock.calls[0][0]).toMatchObject({
    tumabodaContactPhone: "+254114000000",
    customer: { phone: "+254712345678" },
    shippingFee: mode === "POD" ? 0 : 300,
  });
});
it("combo only explains zero eligibility", async () => {
  await open(0, 2);
  await payStep();
  expect(screen.queryByPlaceholderText("Promo code")).toBeNull();
  expect(screen.getByText(/Combos already/)).toBeTruthy();
});
it("mixed minimum includes combos, discount base excludes them, pay stays disabled during validation", async () => {
  await open(1000, 2);
  await payStep();
  type(phone, "0712345678");
  m.promo.mockImplementationOnce(() => new Promise(() => {}));
  type("Promo code", "SAVE");
  click(/^Apply$/);
  expect(JSON.parse(m.promo.mock.calls[0][1].body)).toMatchObject({
    subtotal: 1000,
    orderTotal: 5000,
  });
  expect((screen.getByText(/Checking total/) as HTMLButtonElement).disabled).toBe(true);
});
it("verified guest Max uses only effective points and discounts totals", async () => {
  await open(1000, 0);
  await payStep();
  click(/Mock verified guest/);
  click(/^Max$/);
  await screen.findByText(/2000 Reward Coupons selected/);
  await screen.findByText(/^Pay .*800.*with M-Pesa/);
  type(phone, "0712345678");
  click(/^Pay .*with M-Pesa/);
  await waitFor(() => expect(m.place).toHaveBeenCalled());
  expect(m.place.mock.calls[0][0]).toMatchObject({
    couponToken: "mock",
    redeemPoints: 2000,
    expectedTotal: 800,
  });
});
it("promo after decline requires a new reviewed order", async () => {
  await open(1000, 0);
  await payStep();
  type(phone, "0712345678");
  click(/^Pay .*with M-Pesa/);
  await screen.findByText("Payment failed");
  click(/Cancel unpaid order and edit/);
  await screen.findByText(/Continue to payment/);
  click(/Continue to payment/);
  type("Promo code", "SAVE");
  click(/^Apply$/);
  await screen.findByText(/^Pay .*900.*with M-Pesa/);
  click(/^Pay .*with M-Pesa/);
  await waitFor(() => expect(m.place).toHaveBeenCalledTimes(2));
  expect(m.place.mock.calls[1][0].idempotencyKey).not.toBe(m.place.mock.calls[0][0].idempotencyKey);
  expect(m.place.mock.calls[1][0].promoCode).toBe("SAVE");
});
it("new rider defaults before deliberate payer edit", async () => {
  localStorage.setItem(
    "mpk_guest_checkout_details_v1",
    JSON.stringify({
      phone: "0712345678",
      tumabodaPhone: "0712345678",
      expiresAt: Date.now() + 60000,
    }),
  );
  await open(1000, 0);
  await payStep(true);
  expect((screen.getByPlaceholderText(phone) as HTMLInputElement).value).toBe("0114000000");
});
it("untouched payer follows rider correction, explicitly different payer remains", async () => {
  await open(1000, 1);
  await payStep(true);
  click(/Edit order details/);
  type(phone, "0114000002");
  click(/Continue to payment/);
  expect((screen.getByPlaceholderText(phone) as HTMLInputElement).value).toBe("0114000002");
  type(phone, "0712345678");
  click(/Edit order details/);
  type(phone, "0114000003");
  click(/Continue to payment/);
  expect((screen.getByPlaceholderText(phone) as HTMLInputElement).value).toBe("0712345678");
});
it("changed order total stops before prompt", async () => {
  await open(1000, 2);
  await payStep();
  type(phone, "0712345678");
  m.place.mockResolvedValueOnce({ order: { id: "o", reference: "R", total: 5100 } });
  click(/^Pay .*with M-Pesa/);
  await screen.findByTestId("total-mismatch");
  expect(m.stk).not.toHaveBeenCalled();
});
it("invalid payer blocks order", async () => {
  await open(0, 1);
  await payStep();
  type(phone, "0712");
  click(/^Pay .*with M-Pesa/);
  expect(m.place).not.toHaveBeenCalled();
  expect(document.getElementById("mpesa-phone-error")).toBeTruthy();
});
it("combo-only with delivery excludes rewards", async () => {
  await open(0, 2);
  await payStep(true);
  expect(screen.queryByText(/Mock verified guest/)).toBeNull();
});
it("declined prompt followed by new recipient starts refreshed checkout", async () => {
  await open(1000, 0);
  await payStep(true);
  click(/^Pay .*with M-Pesa/);
  await screen.findByText("Payment failed");
  click(/Cancel unpaid order and edit/);
  await screen.findByText(/Continue to payment/);
  type(phone, "0114000009");
  click(/Continue to payment/);
  await screen.findByText(/^Pay .*with M-Pesa/);
  click(/^Pay .*with M-Pesa/);
  await waitFor(() => expect(m.stk).toHaveBeenCalledTimes(2));
  expect(m.place).toHaveBeenCalledTimes(2);
  expect(m.place.mock.calls[1][0].tumabodaContactPhone).toBe("+254114000009");
  expect(m.stk.mock.calls[1][1]).toBe("+254114000009");
});
import { ComboPriceChangedError } from "@/lib/combos";
it("two combos repriced before payment require review", async () => {
  await open(0, 2);
  await payStep();
  type(phone, "0712345678");
  m.place.mockRejectedValueOnce(
    new ComboPriceChangedError({
      code: "COMBO_PRICE_CHANGED",
      message: "Review",
      comboTotal: 4200,
      comboTotalShown: 4000,
      groups: [
        { name: "Set 0", groupId: "0", result: null },
        { name: "Set 1", groupId: "1", result: null },
      ],
    }),
  );
  click(/^Pay .*with M-Pesa/);
  await screen.findByText("The price of your combos changed");
  expect(m.stk).not.toHaveBeenCalled();
});
it("mixed promo accepted and forwarded for 4900", async () => {
  await open(1000, 2);
  await payStep();
  type(phone, "0712345678");
  type("Promo code", "SAVE");
  click(/^Apply$/);
  await screen.findByText(/SAVE applied/);
  m.place.mockResolvedValueOnce({ order: { id: "o", reference: "R", total: 4900 } });
  await screen.findByText(/^Pay .*4,900.*with M-Pesa/);
  click(/^Pay .*4,900.*with M-Pesa/);
  await waitFor(() => expect(m.stk).toHaveBeenCalled());
  expect(m.place.mock.calls[0][0].promoCode).toBe("SAVE");
  expect(m.stk.mock.calls[0][3]).toBe(4900);
});
it("invalid promo surfaces reason and keeps full total", async () => {
  await open(1000, 0);
  await payStep();
  m.promo.mockResolvedValueOnce(json({ valid: false, message: "Expired offer" }));
  type("Promo code", "OLD");
  click(/^Apply$/);
  await screen.findByText("Expired offer");
  expect(screen.getByText(/^Pay .*1,000.*with M-Pesa/)).toBeTruthy();
});
it("guest cannot stack promo and points", async () => {
  await open(1000, 1);
  await payStep();
  click(/Mock verified guest/);
  type("Promo code", "SAVE");
  fireEvent.click(
    screen.getByPlaceholderText("Promo code").parentElement!.querySelector("button")!,
  );
  await screen.findByText(/SAVE applied/);
  expect(screen.queryByText(/^Max$/)).toBeNull();
});

it.each(["FAILED", "SUCCESS"])("checks %s before retrying an unchanged order", async (status) => {
  await open(1000, 0);
  await payStep(true);
  click(/^Pay .*with M-Pesa/);
  await screen.findByText("Payment failed");
  m.status.mockResolvedValue({ status });
  click(/^Try again$/);
  await waitFor(() => expect(m.status).toHaveBeenCalled());
  if (status === "FAILED") {
    await waitFor(() => expect(m.stk).toHaveBeenCalledTimes(2));
    expect(m.stk.mock.calls[1][3]).toBe(m.place.mock.calls[0][0].expectedTotal);
  } else {
    await waitFor(() => expect(screen.queryByText("Payment failed")).toBeNull());
    expect(m.stk).toHaveBeenCalledTimes(1);
  }
  expect(m.place).toHaveBeenCalledTimes(1);
});
