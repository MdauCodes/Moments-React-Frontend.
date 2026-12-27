import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const order = {
  reference: "ORD-1", status: "DELIVERED", statusV2: null, fulfillmentType: "DELIVERY", total: 1000, subtotal: 1000, shippingFee: 0,
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), items: [], trackingEvents: [], verified: true,
  customerEmail: "a@b.co",
};
const trackByReference = vi.fn();
const findByEmail = vi.fn();
const sendOrderOtp = vi.fn();
vi.mock("@/services/orderStore", () => ({
  orderStore: {
    trackByReference: (...a: unknown[]) => trackByReference(...a),
    findByEmail: (...a: unknown[]) => findByEmail(...a),
    getTrackRefundRequest: vi.fn().mockResolvedValue(null),
    sendOrderOtp: (...a: unknown[]) => sendOrderOtp(...a),
    verifyOrderOtp: vi.fn(),
  },
}));
vi.mock("@/services/refundStore", () => ({
  refundEligibility: (o: { status: string }) => (o.status === "DELIVERED" ? { eligible: true, daysRemaining: 10 } : { eligible: false, reason: "Order has not been delivered yet" }),
  cancelOption: () => ({ kind: "none" }),
}));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ companyPhone: "0700", whatsappNumber: "254700000000" }) }));
vi.mock("@/contexts/AuthContext", () => ({ authFetch: vi.fn(), getAccessToken: () => null }));
vi.mock("@/components/GoogleReviewPrompt", () => ({ GoogleReviewPrompt: () => null }));
vi.mock("@/components/TumaBodaTrackingWidget", () => ({ TumaBodaTrackingWidget: () => null }));
vi.mock("@/lib/pushNotifications", () => ({ getPushPermissionState: () => "denied", subscribeToPush: vi.fn() }));
vi.mock("@/services/pushApi", () => ({ getPublicVapidPublicKey: vi.fn(), subscribeCustomerPush: vi.fn() }));
vi.mock("html5-qrcode", () => ({ Html5Qrcode: class {} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import TrackPage from "@/routes/orders.track";

const ID = "Report a problem with this order";
function open(help: string) {
  return render(<MemoryRouter initialEntries={[`/orders/track?ref=ORD-1&help=${help}&utm_source=email`]}><TrackPage /></MemoryRouter>);
}

beforeEach(() => {
  sessionStorage.clear();
  trackByReference.mockReset();
  findByEmail.mockReset();
  sendOrderOtp.mockReset();
  sendOrderOtp.mockResolvedValue(undefined);
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] }) as unknown as typeof fetch;
  trackByReference.mockImplementation(async (_r: string, email?: string, token?: string) =>
    ({ order: email && token ? order : { ...order, verified: false } }));
  findByEmail.mockResolvedValue({ rows: [order], totalPages: 1, page: 0 });
});
afterEach(() => cleanup());

async function sendEmail() {
  fireEvent.change(screen.getByLabelText("Email used at checkout"), { target: { value: "a@b.co" } });
  fireEvent.click(screen.getByText("Send me a code"));
}

describe("order email deep links", () => {
  it("starts on the email step for that order, with the help line and the email field focused", async () => {
    open("problem");
    await screen.findByText("Confirm your email to report a problem with this order.");
    expect((screen.getByLabelText("Order number") as HTMLInputElement).value).toBe("ORD-1");
    expect(document.activeElement).toBe(screen.getByLabelText("Email used at checkout"));
    expect(screen.queryByText("By Email")).toBeNull();
    expect(screen.queryByText(ID)).toBeNull();
    expect(screen.queryByLabelText("Details")).toBeNull();
    // Only the reference-only lookup ran, no email or token yet.
    expect(trackByReference).toHaveBeenCalledWith("ORD-1");
    expect(trackByReference).not.toHaveBeenCalledWith("ORD-1", expect.anything(), expect.anything());
  });

  it("after the email is given, asks for a code and shows no form until it is verified", async () => {
    open("problem");
    await screen.findByLabelText("Email used at checkout");
    await sendEmail();
    await waitFor(() => expect(sendOrderOtp).toHaveBeenCalledWith("ORD-1", "a@b.co"));
    expect(screen.queryByText(ID)).toBeNull();
    expect(screen.queryByLabelText("Details")).toBeNull();
  });

  it("help=problem opens the complaint form once verified", async () => {
    sessionStorage.setItem("order-otp-token:ORD-1:a@b.co", "tok");
    open("problem");
    await screen.findByLabelText("Email used at checkout");
    await sendEmail();
    await screen.findByText(ID);
    await screen.findByLabelText("Details");
    expect((screen.getAllByLabelText("Order number").pop() as HTMLInputElement).value).toBe("ORD-1");
  });

  it("help=return opens the refund form once verified, not the complaint form", async () => {
    sessionStorage.setItem("order-otp-token:ORD-1:a@b.co", "tok");
    open("return");
    await screen.findByText("Confirm your email to ask for a return.");
    await sendEmail();
    await screen.findByText("Request a replacement or store credit");
    expect(screen.queryByLabelText("Details")).toBeNull();
  });

  it("ignores an unknown help value and keeps the normal tabs", async () => {
    open("nonsense");
    await screen.findByText("search by the email used at checkout");
    expect(screen.getByText("By Email")).toBeTruthy();
    expect(screen.queryByText(/Confirm your email to/)).toBeNull();
  });
});

describe("parcel locker order", () => {
  it("says it is in the locker and asks for no confirmation", async () => {
    const locker = {
      ...order, status: "DISPATCHED", statusV2: "IN_LOCKER", fulfillmentType: "CHUI_LOCKER", chuiLockerName: "Sarit",
    };
    trackByReference.mockImplementation(async (_r: string, email?: string, token?: string) =>
      ({ order: email && token ? locker : { ...locker, verified: false } }));
    sessionStorage.setItem("order-otp-token:ORD-1:a@b.co", "tok");
    open("problem");
    await screen.findByLabelText("Email used at checkout");
    await sendEmail();
    await screen.findByText("Your order is in the locker. Chui has sent you the code that opens it. Please collect it within 3 days.");
    expect(screen.queryByText(/confirm/i, { selector: "button" })).toBeNull();
  });
});
