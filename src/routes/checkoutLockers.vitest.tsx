// The delivery step: the four choices, Chui parcel lockers and what happens when TumaBoda cannot help.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
const m = vi.hoisted(() => ({
  cart: {} as any, place: vi.fn(), status: vi.fn(), stk: vi.fn(),
  lockers: {} as any, covered: true, quote: {} as any, slowQuote: false, reopen: 200,
  auth: { authChecked: true, isAuthenticated: false, user: null as any },
  member: false, suggestion: null as any,
}));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => m.cart }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => m.auth,
  authFetch: vi.fn(async (url: any) => String(url).includes("restaurant/me")
    ? new Response(JSON.stringify(m.member ? { restaurantName: "R" } : {}), { status: m.member ? 200 : 404 })
    : new Response("{}", { status: 503 })),
}));
vi.mock("@/services/orderStore", () => ({
  orderStore: { getPaymentStatus: m.status, placeOrder: m.place, startMpesaStk: m.stk },
}));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/RewardDeliveryBanners", () => ({ RewardDeliveryBanners: () => null, REWARD_BANNER_SPACER_CLASS: "" }));
vi.mock("@/components/CheckoutCouponUnlock", () => ({ CheckoutCouponUnlock: () => null }));
vi.mock("@/components/CheckoutFeedbackCards", () => ({ PaymentFailedFeedback: () => null }));
vi.mock("@/components/AddressAutocompleteInput", () => ({
  AddressAutocompleteInput: ({ onSelect }: any) => (
    <>
      <button type="button" onClick={() => onSelect({ county: null, description: "Unknown Place", latitude: -1.26, longitude: 36.8 })}>
        Mock destination without county
      </button>
      <button type="button" onClick={() => onSelect({ county: "Kiambu", description: "Kiambu pin", latitude: -1.17, longitude: 36.83 })}>
        Mock Kiambu destination
      </button>
      <button type="button" onClick={() => onSelect({ county: "Nairobi", description: "Westlands", latitude: -1.26, longitude: 36.8 })}>
        Mock destination
      </button>
      <button type="button" onClick={() => onSelect({ county: "Nairobi", description: "Kimathi Street", latitude: -1.2841, longitude: 36.8233 })}>
        Mock CBD destination
      </button>
    </>
  ),
}));
import Checkout from "./checkout";
import { saveCheckoutDraft, viewerOf } from "@/lib/checkoutResume";
import { LockerRefusedError } from "@/lib/lockerClosedError";

const SESSION = "s1";
const locker = (code: string, name: string, latitude: number, longitude: number, openingHours: any = "24 hours") => ({
  code, name, address: name + " road", city: "Nairobi", latitude, longitude, openingHours,
});
const OFFER = {
  offered: true,
  fee: 249,
  lockers: [
    locker("K1", "Prestige Plaza", -1.3001, 36.7884),
    locker("K2", "Chaka Road Mall", -1.2925, 36.7895, null),
    locker("R1", "Ruiru Station", -1.1487, 36.963),
  ],
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
const click = (r: RegExp) => fireEvent.click(screen.getByText(r));
const card = (way: string) => screen.getByTestId(`way-${way}`);
const summary = () => screen.getByTestId("delivery-summary").textContent;

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.setItem("mpk_session_id", SESSION);
  m.lockers = { data: OFFER };
  m.covered = true;
  m.slowQuote = false;
  m.reopen = 200;
  m.auth = { authChecked: true, isAuthenticated: false, user: null };
  m.member = false;
  m.suggestion = null;
  m.quote = { available: true, mode: "UPFRONT", customerFacingFeeKes: 300 };
  m.cart = {
    items: [{ id: "p", productId: "p", productName: "Cup", quantity: 1, unitPrice: 1000, lineTotal: 1000 }],
    combos: [], comboTotal: 0, cartTotal: 1000, promoEligibleSubtotal: 1000, pointsEligibleAmount: 1000,
    storeCartSynced: true, refreshCart: async () => {}, clearCart: vi.fn(),
  };
  vi.stubGlobal("fetch", vi.fn(async (url: any, req: any) => {
    const u = String(url);
    if (u.includes("chui/lockers")) return m.lockers === null ? json({}, 503) : json(m.lockers);
    if (u.includes("delivery-coverage")) return json({ covered: m.covered });
    if (u.includes("tumaboda/quote")) return m.slowQuote ? new Promise<Response>(() => {}) : json(m.quote);
    if (u.includes("cart/totals")) return json({ finalTotal: m.cart.cartTotal + JSON.parse(req.body).deliveryFee });
    if (u.includes("courier-suggestion")) return m.suggestion ? json(m.suggestion) : json({}, 503);
    if (u.includes("cart/reopen")) return json({}, m.reopen);
    return json({}, 503);
  }));
  m.place.mockImplementation(async (p: any) => ({ order: { id: "o", reference: "R", total: p.expectedTotal } }));
  m.stk.mockResolvedValue({ success: false, message: "Mock decline" });
  m.status.mockResolvedValue({ status: "PROCESSING", noAttempt: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "geolocation");
});

const mount = () => render(<MemoryRouter><Checkout /></MemoryRouter>);
async function delivery() {
  mount();
  fireEvent.change(await screen.findByPlaceholderText("Jane Wanjiru"), { target: { value: "Test" } });
  fireEvent.change(screen.getByPlaceholderText("you@example.com"), { target: { value: "a@example.com" } });
  click(/^Continue$/);
  click(/^Continue$/);
}
async function openLockers() {
  await delivery();
  fireEvent.click(await screen.findByTestId("way-locker"));
}
function chooseNearKilimani() {
  fireEvent.change(screen.getByLabelText("Find a locker near"), { target: { value: "Kilim" } });
  fireEvent.click(screen.getByRole("button", { name: "Kilimani" }));
}
function pick(name: string) {
  const row = screen.getAllByTestId("locker-row").find((r) => r.textContent!.includes(name))!;
  fireEvent.click(within(row).getByText("Choose this locker"));
}
async function toPayment() {
  // Still ticked when coming back to the step: a second click would untick it.
  const consent = document.getElementById("dpa-consent")!;
  if (consent.getAttribute("aria-checked") !== "true" && !(consent as HTMLInputElement).checked) fireEvent.click(consent);
  click(/Continue to payment/);
  await screen.findByText(/^Pay .*with M-Pesa/);
}
function payNow() {
  fireEvent.change(screen.getByPlaceholderText("0712 345 678 or 0112 345 678"), { target: { value: "0712345678" } });
  click(/^Pay .*with M-Pesa/);
}
const draft = (extra: object) => saveCheckoutDraft({
  owner: viewerOf(null, SESSION).owner, step: "delivery", name: "Test", email: "a@example.com",
  fulfillment: "CHUI_LOCKER", lockerCode: "K1", ...extra,
});

it("offers four choices when the store offers lockers, with the store's fee", async () => {
  await delivery();
  expect((await screen.findByTestId("card-locker")).textContent).toContain("KES 249");
  expect(screen.getAllByTestId(/^way-/).map((e) => e.getAttribute("data-testid")))
    .toEqual(["way-pickup", "way-tuma", "way-locker", "way-manual"]);
});

it.each([
  ["not offered", { offered: false, fee: null, lockers: [] }],
  ["an empty list", { offered: true, fee: 249, lockers: [] }],
  ["no fee", { offered: true, fee: null, lockers: OFFER.lockers }],
  ["a failed call", null],
])("says nothing about lockers with %s", async (_, answer) => {
  m.lockers = answer;
  await delivery();
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getAllByTestId(/^way-/)).toHaveLength(3);
  expect(document.body.textContent).not.toMatch(/locker|chui/i);
  fireEvent.click(card("pickup"));
  await toPayment();
});

it("lists nearest first, adds the fee to the total and M-Pesa amount, and orders with the locker only", async () => {
  await openLockers();
  chooseNearKilimani();
  const rows = screen.getAllByTestId("locker-row").map((r) => r.textContent);
  expect(rows[0]).toContain("Chaka Road Mall");
  expect(rows[0]).toContain("Opening hours not given");
  expect(rows[1]).toContain("Listed as open 24 hours");
  expect(screen.getByText("Choose a locker to continue")).toBeTruthy();
  pick("Prestige Plaza");
  expect(screen.getByText("What happens next")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Directions to Prestige Plaza" }).getAttribute("href")).toContain("google.com/maps");
  expect(summary()).toContain("KES 1,249");
  await toPayment();
  payNow();
  await waitFor(() => expect(m.stk).toHaveBeenCalled());
  const order = m.place.mock.calls[0][0];
  expect(order).toMatchObject({ fulfillmentType: "CHUI_LOCKER", chuiLockerCode: "K1", shippingFee: 249, expectedTotal: 1249 });
  expect(order.dropoffLat).toBeUndefined();
  expect(order.tumabodaContactPhone).toBeUndefined();
  expect(order.customer).toMatchObject({ address: "", city: "", county: "" });
  expect(m.stk.mock.calls[0][3]).toBe(1249);
});

it("switching from a locker to another choice removes the fee", async () => {
  await openLockers();
  chooseNearKilimani();
  pick("Prestige Plaza");
  fireEvent.click(card("pickup"));
  expect(summary()).toContain("KES 1,000");
  expect(summary()).not.toContain("249");
  await toPayment();
  payNow();
  await waitFor(() => expect(m.place).toHaveBeenCalled());
  expect(m.place.mock.calls[0][0]).toMatchObject({ fulfillmentType: "PICKUP", shippingFee: 0 });
  expect(m.place.mock.calls[0][0].chuiLockerCode).toBeUndefined();
});

it("offers manual delivery first when no locker is near, with lockers on request", async () => {
  await openLockers();
  fireEvent.change(screen.getByLabelText("Find a locker near"), { target: { value: "Nakuru" } });
  fireEvent.keyDown(screen.getByLabelText("Find a locker near"), { key: "Enter" });
  expect(screen.getByText("No locker near Nakuru yet")).toBeTruthy();
  expect(screen.queryAllByTestId("locker-row")).toHaveLength(0);
  click(/Show lockers anyway/);
  expect(screen.getAllByTestId("locker-row")).toHaveLength(3);
});

it("lists by area with counts, and says a refused location is fine", async () => {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: (_: unknown, no: () => void) => no() },
  });
  await openLockers();
  expect(screen.getByText("2 lockers")).toBeTruthy();
  click(/Use my location/);
  expect(screen.getByText("We could not get your location")).toBeTruthy();
  click(/Kilimani and Hurlingham/);
  expect(screen.getAllByTestId("locker-row")).toHaveLength(2);
});

it("asks for an email in the panel when the contact step has none", async () => {
  draft({ email: "" });
  mount();
  const box = await screen.findByLabelText("Your email, needed for a locker");
  expect(screen.getByText("Enter your email to continue")).toBeTruthy();
  fireEvent.change(box, { target: { value: "b@example.com" } });
  expect(screen.getByLabelText("Your email, needed for a locker")).toBeTruthy();
  await toPayment();
});

it("goes back to the delivery step when the chosen locker has just closed", async () => {
  await openLockers();
  chooseNearKilimani();
  pick("Prestige Plaza");
  await toPayment();
  m.place.mockRejectedValueOnce(new LockerRefusedError("LOCKER_CLOSED"));
  payNow();
  await screen.findByText("Prestige Plaza has just closed. Nothing was charged.");
  expect(m.stk).not.toHaveBeenCalled();
  const rows = screen.getAllByTestId("locker-row").map((r) => r.textContent);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain("Chaka Road Mall");
  expect(summary()).not.toContain("249");
});

it("keeps a saved locker, and drops one that is no longer in the list", async () => {
  draft({ lockerCode: "GONE", detailsConfirmed: true });
  mount();
  await screen.findByLabelText("Find a locker near");
  expect(screen.getByText("Choose a locker to continue")).toBeTruthy();
  cleanup();
  draft({ detailsConfirmed: true });
  mount();
  await screen.findByText("Chui locker: Prestige Plaza");
});

it("drops a saved locker when lockers are no longer offered", async () => {
  m.lockers = { offered: false, fee: null, lockers: [] };
  draft({ detailsConfirmed: true });
  mount();
  await screen.findByText(/Continue to payment/);
  expect(screen.queryByTestId("panel-locker")).toBeNull();
  expect(screen.queryByTestId("delivery-summary")).toBeNull();
});

it("keeps TumaBoda chosen out of its area and offers lockers or manual", async () => {
  m.covered = false;
  await delivery();
  fireEvent.click(await screen.findByTestId("way-tuma"));
  click(/^Mock destination$/);
  await screen.findByText("TumaBoda does not reach this address yet");
  expect(card("tuma").getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("See lockers near you")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Manual delivery" }));
  expect(card("manual").getAttribute("aria-pressed")).toBe("true");
});

it("says TumaBoda is unavailable, keeps the address and tries again", async () => {
  m.quote = { available: false, reason: "CREDIT", message: "Store balance is low" };
  await delivery();
  fireEvent.click(card("tuma"));
  click(/^Mock destination$/);
  await screen.findByText("TumaBoda is not available right now", undefined, { timeout: 6000 });
  expect(screen.queryByText(/balance/i)).toBeNull();
  expect(card("tuma").getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByText("Westlands")).toBeTruthy();
  m.quote = { available: true, mode: "UPFRONT", customerFacingFeeKes: 300 };
  click(/^Try again$/);
  await screen.findByText("Delivery to your door: KES 300", undefined, { timeout: 6000 });
});

it("keeps hand delivery inside the TumaBoda card for a CBD address", async () => {
  await delivery();
  fireEvent.click(card("tuma"));
  click(/Mock CBD destination/);
  fireEvent.click(await screen.findByRole("radio", { name: /by hand: KES 150/ }));
  expect(card("tuma").getAttribute("aria-pressed")).toBe("true");
  expect(summary()).toContain("KES 1,150");
  fireEvent.click(card("manual"));
  expect(summary()).not.toContain("150");
});

it("does not leave the spinner behind when the address changes while the fee is being worked out", async () => {
  m.slowQuote = true;
  await delivery();
  fireEvent.click(card("tuma"));
  click(/^Mock destination$/);
  await screen.findByText("Calculating delivery fee…");
  await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).includes("tumaboda/quote"))).toBe(true));
  click(/^Change$/);
  m.covered = false;
  click(/^Mock destination$/);
  await screen.findByText("TumaBoda does not reach this address yet");
});

it("returns a restored payment screen to the card when TumaBoda cannot price it", async () => {
  m.quote = { available: false };
  draft({
    fulfillment: "TUMABODA_DELIVERY", lockerCode: "", detailsConfirmed: true, county: "Nairobi",
    resolvedAddress: { county: "Nairobi", description: "Westlands", latitude: -1.26, longitude: 36.8, placeId: null },
  });
  mount();
  await screen.findByText("TumaBoda is not available right now", undefined, { timeout: 6000 });
});

it("applies a saved locker, and hides the shortcut when that locker has gone", async () => {
  const save = (lockerCode: string) => localStorage.setItem("mpk_guest_checkout_details_v1", JSON.stringify({
    name: "Test", email: "a@example.com", fulfillment: "CHUI_LOCKER", lockerCode, expiresAt: Date.now() + 60000,
  }));
  save("K1");
  await delivery();
  fireEvent.click(await screen.findByText("Use these"));
  expect(screen.getByText("Your locker")).toBeTruthy();
  expect(summary()).toContain("KES 1,249");
  cleanup();
  sessionStorage.clear();
  save("GONE");
  await delivery();
  await screen.findByTestId("way-locker");
  expect(screen.queryByText("Use these")).toBeNull();
});

const UNAVAILABLE = "Parcel lockers are not available right now. Nothing was charged. Please choose another way.";
const reopened = () => vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes("cart/reopen"));
async function lockerToPayment() {
  await openLockers();
  chooseNearKilimani();
  pick("Prestige Plaza");
  await toPayment();
}

it("hides the locker card when lockers were switched off before the order was made", async () => {
  await lockerToPayment();
  m.place.mockRejectedValueOnce(new LockerRefusedError("LOCKERS_UNAVAILABLE"));
  payNow();
  await screen.findByText(UNAVAILABLE);
  expect(screen.queryByTestId("way-locker")).toBeNull();
  expect(reopened()).toHaveLength(0);
});

it.each([200, 409])("releases the unpaid order and uses a new key when the locker closes at payment (reopen %i)", async (status) => {
  m.reopen = status;
  m.status.mockResolvedValue({ status: "FAILED", orderClosed: status === 409 });
  await lockerToPayment();
  m.stk.mockResolvedValueOnce({ success: false, errorCode: "LOCKER_CLOSED" });
  payNow();
  await screen.findByText("Prestige Plaza has just closed. Nothing was charged.");
  expect(reopened()).toHaveLength(1);
  pick("Chaka Road Mall");
  await toPayment();
  payNow();
  await waitFor(() => expect(m.place).toHaveBeenCalledTimes(2));
  const [first, second] = m.place.mock.calls.map((c) => c[0]);
  expect(second.idempotencyKey).not.toBe(first.idempotencyKey);
  expect(second.chuiLockerCode).toBe("K2");
  expect(second.items).toHaveLength(1);
});

it("releases the unpaid order and hides the card when lockers are switched off at payment", async () => {
  await lockerToPayment();
  m.stk.mockResolvedValueOnce({ success: false, errorCode: "LOCKERS_UNAVAILABLE" });
  payNow();
  await screen.findByText(UNAVAILABLE);
  expect(reopened()).toHaveLength(1);
  expect(screen.queryByTestId("way-locker")).toBeNull();
  fireEvent.click(card("pickup"));
  await toPayment();
  payNow();
  await waitFor(() => expect(m.place).toHaveBeenCalledTimes(2));
  expect(m.place.mock.calls[1][0].chuiLockerCode).toBeUndefined();
});

it("keeps the order when the re-open call gives no answer", async () => {
  m.reopen = 503;
  await lockerToPayment();
  m.stk.mockResolvedValueOnce({ success: false, errorCode: "LOCKER_CLOSED" });
  payNow();
  await screen.findByText(/If you already entered your PIN/);
  expect(screen.getByText("Cancel unpaid order and edit")).toBeTruthy();
});

it("places no second order when the re-open is refused while a payment is open", async () => {
  m.reopen = 409;
  await lockerToPayment();
  m.stk.mockResolvedValueOnce({ success: false, errorCode: "LOCKER_CLOSED" });
  m.status.mockResolvedValue({ status: "PROCESSING" });
  payNow();
  await waitFor(() => expect(m.status).toHaveBeenCalled());
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText(/has just closed/)).toBeNull();
  expect(screen.queryByText(/^Pay .*with M-Pesa/)).toBeNull();
  expect(m.place).toHaveBeenCalledTimes(1);
});

it("asks M-Pesa for the store's own total when it differs, as for a test account paying KES 1", async () => {
  await lockerToPayment();
  m.place.mockResolvedValueOnce({ order: { id: "o", reference: "R", total: 1001 } });
  payNow();
  await screen.findByTestId("total-mismatch");
  click(/^Pay Ksh 1,001$/);
  await waitFor(() => expect(m.stk).toHaveBeenCalled());
  expect(m.stk.mock.calls[0][3]).toBe(1001);
});

function chooseCounty(name: string) {
  const box = screen.getByPlaceholderText("Select county…");
  fireEvent.change(box, { target: { value: name } });
  fireEvent.click(screen.getAllByRole("button", { name })[0]);
}
const chosen = (way: string) => card(way).getAttribute("aria-pressed");
const typeTown = (v: string) => fireEvent.change(screen.getByLabelText("Destination town"), { target: { value: v } });

it("keeps an order the store has not cancelled, claims nothing about money and lets the shopper try again", async () => {
  m.reopen = 409;
  await lockerToPayment();
  m.stk.mockResolvedValueOnce({ success: false, errorCode: "LOCKER_CLOSED" });
  payNow();
  const said = await screen.findByText(/has just closed\./);
  expect(said.textContent).toContain("If you already entered your PIN, wait for the M-Pesa message before paying again");
  expect(said.textContent).toContain("order reference R");
  expect(said.textContent).not.toContain("Nothing was charged");
  click(/^Try again$/);
  await waitFor(() => expect(m.stk).toHaveBeenCalledTimes(2));
  expect(m.place).toHaveBeenCalledTimes(1);
});

it("stays on manual delivery when the courier suggestion is hand delivery", async () => {
  m.suggestion = { courierType: "HAND_DELIVERY", courierServiceName: "Moments Packaging (in-house)" };
  await delivery();
  fireEvent.click(card("manual"));
  typeTown("Nairobi CBD");
  await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).includes("courier-suggestion"))).toBe(true));
  await new Promise((r) => setTimeout(r, 50));
  expect(chosen("manual")).toBe("true");
  expect(chosen("tuma")).toBe("false");
});

it("takes the county from every new address, blank when unknown", async () => {
  await delivery();
  fireEvent.click(card("tuma"));
  click(/^Mock destination$/);
  click(/^Change$/);
  click(/^Mock destination$/);
  click(/^Change$/);
  click(/Mock destination without county/);
  expect(screen.getByText("Confirm your county")).toBeTruthy();
});

it("drops the old pin when the town is typed by hand on manual delivery", async () => {
  await delivery();
  fireEvent.click(card("tuma"));
  click(/^Mock destination$/);
  fireEvent.click(card("manual"));
  expect(screen.getByText("Delivering to")).toBeTruthy();
  typeTown("Nakuru");
  await waitFor(() => expect(screen.getByText("Delivering to").parentElement!.textContent).not.toContain("Westlands"));
});

it("restores a saved CBD sacco order as manual delivery, not hand delivery", async () => {
  localStorage.setItem("mpk_guest_checkout_details_v1", JSON.stringify({
    name: "Test", email: "a@example.com", fulfillment: "MANUAL_DELIVERY", courierType: "MATATU", courierServiceName: "2NK",
    county: "Nairobi", resolvedAddress: { county: "Nairobi", description: "Kimathi Street", latitude: -1.2841, longitude: 36.8233, placeId: null },
    expiresAt: Date.now() + 60000,
  }));
  await delivery();
  fireEvent.click(await screen.findByText("Use these"));
  expect(chosen("manual")).toBe("true");
  expect(chosen("tuma")).toBe("false");
  expect(screen.getByDisplayValue("2NK")).toBeTruthy();
});

it("says so when a saved locker has vanished", async () => {
  draft({ lockerCode: "GONE" });
  mount();
  await screen.findByText("The locker you chose before is no longer listed. Please choose another.");
  cleanup();
  sessionStorage.clear();
  localStorage.setItem("mpk_guest_checkout_details_v1", JSON.stringify({
    fulfillment: "CHUI_LOCKER", lockerCode: "GONE", expiresAt: Date.now() + 60000,
  }));
  await delivery();
  await screen.findByText(/The locker you used last time is no longer listed/);
});

it.each([[true, 3], [false, 4]])("restaurant member %s sees %i choices", async (member, count) => {
  m.member = member as boolean;
  m.auth = { authChecked: true, isAuthenticated: true, user: { id: "u", firstName: "Test", lastName: "User", email: "a@example.com" } };
  draft({ owner: "u", fulfillment: "PICKUP", lockerCode: "" });
  mount();
  await waitFor(() => expect(screen.getAllByTestId(/^way-/)).toHaveLength(count as number));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getAllByTestId(/^way-/)).toHaveLength(count as number);
});

async function stuckOrder() {
  m.reopen = 409;
  await lockerToPayment();
  m.stk.mockResolvedValueOnce({ success: false, errorCode: "LOCKER_CLOSED" });
  payNow();
  await screen.findByRole("button", { name: "Start a new order" });
}

it("lets the shopper leave an unpaid order that cannot be re-opened, and order again", async () => {
  await stuckOrder();
  click(/^Start a new order$/);
  await screen.findByText("Your unpaid order R is left. Nothing more is sent for it.");
  click(/^Yes, start a new order$/);
  await screen.findByText(/Prestige Plaza has just closed\. Please choose/);
  expect(document.body.textContent).not.toContain("Nothing was charged");
  expect(localStorage.getItem("mpk_pending_checkouts_v2")).toBeNull();
  chooseNearKilimani();
  pick("Chaka Road Mall");
  await toPayment();
  payNow();
  await waitFor(() => expect(m.place).toHaveBeenCalledTimes(2));
  expect(m.place.mock.calls[1][0].idempotencyKey).not.toBe(m.place.mock.calls[0][0].idempotencyKey);
});

it.each(["PROCESSING", "SUCCESS", "UNKNOWN"])("does not leave the order when its payment is %s", async (status) => {
  await stuckOrder();
  m.status.mockResolvedValue({ status });
  click(/^Start a new order$/);
  await waitFor(() => expect(screen.queryByRole("button", { name: "Start a new order" })).toBeNull());
  expect(screen.queryByText(/is left\./)).toBeNull();
  expect(screen.getByText(/wait for the M-Pesa message/)).toBeTruthy();
  expect(localStorage.getItem("mpk_pending_checkouts_v2")).not.toBeNull();
});

const savedDetails = (extra: object) => localStorage.setItem("mpk_guest_checkout_details_v1", JSON.stringify({
  name: "Test Person", email: "a@example.com", county: "Nakuru", city: "Nakuru", collectorName: "Jane Wanjiru",
  expiresAt: Date.now() + 60000, ...extra,
}));

it("opens an older CBD order without a courier on the TumaBoda card", async () => {
  savedDetails({ fulfillment: "MANUAL_DELIVERY", county: "Nairobi", resolvedAddress: { county: "Nairobi", description: "Kimathi Street", latitude: -1.2841, longitude: 36.8233, placeId: null } });
  await delivery();
  fireEvent.click(await screen.findByText("Use these"));
  expect(chosen("tuma")).toBe("true");
  expect(screen.getByText("Kimathi Street")).toBeTruthy();
});

it("restores a saved manual order that has no pin", async () => {
  savedDetails({ fulfillment: "MANUAL_DELIVERY", courierType: "MATATU", courierServiceName: "2NK" });
  await delivery();
  fireEvent.click(await screen.findByText("Use these"));
  expect(chosen("manual")).toBe("true");
  expect(screen.getByDisplayValue("2NK")).toBeTruthy();
  expect(summary()).toContain("You pay the courier");
});

it.each([["2NK", true], ["", false]])("returns a pinless manual draft with company '%s' to payment: %s", async (company, paying) => {
  draft({
    fulfillment: "MANUAL_DELIVERY", lockerCode: "", detailsConfirmed: true, city: "Nakuru", county: "Nakuru",
    collectorName: "Jane Wanjiru", courierType: "MATATU", courierServiceName: company,
  });
  mount();
  if (paying) await screen.findByText(/^Pay .*with M-Pesa/);
  else await screen.findByText("Tap a choice, or tap More info to read about it first.");
});

it("keeps the county picked by hand when the rider address has none", async () => {
  await delivery();
  fireEvent.click(card("tuma"));
  click(/Pick your county instead/);
  chooseCounty("Nairobi");
  await screen.findByText(/pin your exact/, undefined, { timeout: 6000 });
  click(/Mock destination without county/);
  expect(screen.queryByText("Confirm your county")).toBeNull();
  expect(screen.queryByText("County")).toBeNull();
});

it("clears an untouched courier suggestion when the county is changed by hand", async () => {
  m.suggestion = { courierType: "MATATU", courierServiceName: "2NK", source: "HISTORY" };
  await delivery();
  fireEvent.click(card("manual"));
  typeTown("Nyeri");
  await screen.findByDisplayValue("2NK", undefined, { timeout: 6000 });
  m.suggestion = null;
  chooseCounty("Meru");
  await waitFor(() => expect(screen.queryByDisplayValue("2NK")).toBeNull());
});

const tumaQuote = () => vi.mocked(fetch).mock.calls.filter(([u]) => String(u).includes("tumaboda/quote"));
async function chooseTuma() {
  await delivery();
  fireEvent.click(await screen.findByTestId("way-tuma"));
  click(/^Mock destination$/);
  await waitFor(() => expect(tumaQuote().length).toBeGreaterThan(0));
}

it.each([
  ["a guest", false],
  ["a signed-in shopper who is not a member", true],
])("sends %s's TumaBoda quote as before, with no notice", async (_, signedIn) => {
  m.auth = { authChecked: true, isAuthenticated: signedIn, user: signedIn ? { id: "u", email: "a@example.com" } : null };
  m.quote = { available: true, mode: "UPFRONT", customerFacingFeeKes: 300, deliveryMayChange: null };
  await chooseTuma();
  await waitFor(() => expect(summary()).toContain("KES 300"));
  expect(tumaQuote()).toHaveLength(1);
  expect(tumaQuote()[0][1]).not.toHaveProperty("credentials");
  expect(screen.queryByTestId("delivery-may-change")).toBeNull();
});

it("tells a restaurant member TumaBoda may be changed, keeps it selectable and lets them order", async () => {
  m.auth = { authChecked: true, isAuthenticated: true, user: { id: "u", email: "a@example.com" } };
  m.member = true;
  m.quote = { available: true, mode: "UPFRONT", customerFacingFeeKes: 300, deliveryMayChange: true };
  await chooseTuma();
  await waitFor(() => expect(screen.getAllByTestId("delivery-may-change").length).toBeGreaterThan(1));
  expect(tumaQuote().at(-1)![1]).toHaveProperty("credentials", "include");
  expect(screen.getAllByTestId("delivery-may-change")[0].textContent).toBe(
    "Moments staff may change this delivery to another way that suits you better. We will tell you if we do.");
  expect(screen.getByTestId("way-tuma").getAttribute("aria-pressed")).toBe("true");
  fireEvent.change(screen.getByPlaceholderText("0712 345 678 or 0112 345 678"), { target: { value: "0712345678" } });
  await toPayment();
  expect(screen.getByTestId("delivery-may-change")).toBeTruthy();
});

