// The delivery charge of a restaurant's credit order, paid by M-Pesa before Moments gets it.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const m = vi.hoisted(() => ({ get: vi.fn(), pay: vi.fn(), upload: vi.fn(), rows: [] as any[] }));
vi.mock("@/services/restaurantApi", () => {
  class RestaurantApiError extends Error {
    constructor(message: string, readonly status: number) { super(message); }
  }
  return {
    RestaurantApiError,
    restaurantApi: {
      purchaseOrder: m.get, payDelivery: m.pay, uploadSignedCopy: m.upload,
      purchaseOrders: async () => m.rows, signedCopyFileUrl: () => "",
    },
  };
});
vi.mock("@/components/restaurant/PortalShell", () => ({
  PortalShell: ({ children }: any) => <>{children}</>,
  usePortal: () => ({ restaurant: { businessName: "Kula", myRole: "OWNER", approvalRule: "ANY" }, me: { name: "Ann", phone: "0712345678" } }),
}));

import { RestaurantApiError } from "@/services/restaurantApi";
import RestaurantPoPage from "./restaurant.po";
import { OrderList } from "@/components/restaurant/PoList";
import { poStageExplain, poStageText } from "@/lib/restaurantPortal";

const tryRow = (status: string, extra: object = {}) =>
  ({ at: new Date().toISOString(), phone: "0712***678", amount: 300, status, receipt: null, reason: null, ...extra });
const po = (stage = "AWAITING_DELIVERY_PAYMENT", status = "UNPAID", tries: any[] = [], extra: object = {}) => ({
  orderId: "o1", poNumber: "PO-1", stage, placedBy: { name: "Ann" }, placedAt: "2026-12-29T08:00:00Z",
  lines: [], itemsTotal: 1000, deliveryFee: 300, total: 1300, paymentMethod: "CREDIT", signingMethod: "MANUAL",
  heads: [], signedCopies: [], history: [],
  actions: [{ key: "PAY_DELIVERY", allowed: true, needsApproval: false, approvers: [] }],
  deliveryPayment: { amount: 300, status, tries }, ...extra,
});
const open = () => render(
  <MemoryRouter initialEntries={["/restaurant/orders/o1"]}>
    <Routes><Route path="/restaurant/orders/:orderId" element={<RestaurantPoPage />} /></Routes>
  </MemoryRouter>,
);
const flush = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const button = () => screen.queryByRole("button", { name: /by M-Pesa/ });
const text = () => document.body.textContent!;
async function press() {
  fireEvent.click(button()!);
  await flush();
}

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); m.get.mockResolvedValue(po()); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("says what is owed and why, sends the phone, and allows no second prompt while pending", async () => {
  m.pay.mockResolvedValue({ amount: 300, status: "PENDING", tries: [tryRow("PENDING")] });
  open();
  await flush();
  expect(text()).toContain("Moments gets your order once this is paid. Delivery is not part of your credit");
  expect(button()!.textContent).toContain("Pay KES 300 by M-Pesa");
  m.get.mockResolvedValue(po(undefined, "PENDING", [tryRow("PENDING")]));
  await press();
  expect(m.pay).toHaveBeenCalledWith("o1", "0712345678");
  expect(text()).toContain("Check your phone and enter your M-Pesa PIN");
  await flush(10 * 60_000);
  expect(button()).toBeNull();
  m.get.mockResolvedValue(po("WITH_MOMENTS", "PAID", [tryRow("PAID", { receipt: "QX1" })]));
  await flush(20_000);
  expect(text()).toContain("Delivery charge paid");
  expect(text()).toContain("QX1");
});

it("a failed try shows its reason, lists the tries and can be tried again", async () => {
  m.get.mockResolvedValue(po(undefined, "UNPAID", [tryRow("FAILED", { reason: "Request cancelled by user" })]));
  open();
  await flush();
  expect(text()).toContain("did not go through. Request cancelled by user");
  expect(screen.getByLabelText("Payment tries").textContent).toContain("Failed");
  expect(button()).toBeTruthy();
});

it("an answer of UNPAID means the prompt was not sent", async () => {
  m.pay.mockResolvedValue({ amount: 300, status: "UNPAID", tries: [tryRow("FAILED", { reason: "M-Pesa is busy" })] });
  open();
  await flush();
  await press();
  expect(text()).toContain("The prompt was not sent. M-Pesa is busy");
  expect(button()).toBeTruthy();
});

it.each([
  ["a network error", new RestaurantApiError("offline", 0)],
  ["a server error", new RestaurantApiError("boom", 500)],
  ["an unreadable answer", new SyntaxError("bad json")],
])("after %s it says to wait, not to pay again, and a failed check keeps the page", async (_, error) => {
  m.pay.mockRejectedValue(error);
  open();
  await flush();
  m.get.mockRejectedValue(new Error("offline"));
  await press();
  await flush(5 * 60_000);
  expect(text()).toContain("do not pay again yet");
  expect(text()).toContain("PO-1");
  expect(button()).toBeNull();
  m.get.mockResolvedValue(po(undefined, "PENDING", [tryRow("PENDING")]));
  await flush(20_000);
  expect(text()).toContain("Check your phone");
  expect(button()).toBeNull();
  expect(m.pay).toHaveBeenCalledTimes(1);
});

it("lets the person try again only after two minutes of the store saying nothing was sent", async () => {
  m.pay.mockRejectedValue(new RestaurantApiError("offline", 0));
  open();
  await flush();
  await press();
  await flush(60_000);
  expect(button()).toBeNull();
  await flush(80_000);
  expect(button()).toBeTruthy();
});

it("shows the store's words for a refusal", async () => {
  m.pay.mockRejectedValue(new RestaurantApiError("M-Pesa has not answered about the last prompt yet.", 409));
  open();
  await flush();
  await press();
  expect(text()).toContain("has not answered about the last prompt");
});

it("offers a new prompt for one M-Pesa never answered, as the store does after 25 hours", async () => {
  m.get.mockResolvedValue(po(undefined, "PENDING", [tryRow("PENDING", { at: "2020-01-01T00:00:00Z" })]));
  open();
  await flush();
  expect(text()).toContain("never answered the last prompt");
  expect(button()).toBeTruthy();
});

it("someone who may not pay gets no button", async () => {
  m.get.mockResolvedValue(po(undefined, "UNPAID", [], { actions: [{ key: "PAY_DELIVERY", allowed: false, needsApproval: false, approvers: [] }] }));
  open();
  await flush();
  expect(button()).toBeNull();
  expect(text()).toContain("can pay it");
});

it("a cancelled order asks for no delivery money", async () => {
  m.get.mockResolvedValue(po("CANCELLED", "UNPAID", []));
  open();
  await flush();
  expect(text()).not.toContain("Pay for delivery");
  expect(button()).toBeNull();
  cleanup();
  m.get.mockResolvedValue(po("CANCELLED", "UNPAID", [tryRow("FAILED")]));
  open();
  await flush();
  expect(text()).toContain("Delivery charge · KES 300");
  expect(text()).not.toContain("Pay for delivery");
});

it("after the signed copy is uploaded, lands on the delivery step", async () => {
  const scroll = vi.fn();
  Element.prototype.scrollIntoView = scroll;
  m.get.mockResolvedValue(po("AWAITING_SIGNED_COPY", "UNPAID", [], { deliveryPayment: null, canUpload: true, actions: [] }));
  m.upload.mockResolvedValue({});
  open();
  await flush();
  const input = document.querySelector('input[type="file"]:not([capture])')!;
  fireEvent.change(input, { target: { files: [new File(["x"], "po.pdf", { type: "application/pdf" })] } });
  m.get.mockResolvedValue(po());
  fireEvent.click(screen.getByRole("button", { name: /Upload the signed copy/ }));
  await flush();
  await flush();
  expect(text()).toContain("Pay for delivery below and it goes to Moments");
  expect(text()).not.toContain("goes on your credit account and on to Moments");
  expect(scroll).toHaveBeenCalled();
});

it("names the new stages, keeps unknown ones harmless, and the list asks to pay for delivery", () => {
  expect(poStageText("AWAITING_DELIVERY_PAYMENT").label).toBe("Pay for delivery");
  expect(poStageText("SIGNED_READY").label).toBe("Signed and ready");
  expect(poStageExplain("SIGNED_READY").text).toContain("It has not left yet");
  expect(poStageExplain("AWAITING_SIGNED_COPY", { paymentMethod: "CREDIT" }).text).toContain("delivery charge by M-Pesa");
  expect(poStageText("SOMETHING_NEW").label).toBe("In progress");
  expect(poStageExplain("SOMETHING_NEW").text).toBeTruthy();
  const row = { orderId: "o1", poNumber: "PO-1", stage: "AWAITING_DELIVERY_PAYMENT" as const, placedBy: { name: "Ann" }, placedAt: "2026-12-29T08:00:00Z", total: 1300, itemCount: 1, needsMe: true, awaitingPayment: false, amountDue: 0 };
  render(<MemoryRouter><OrderList title="Needs you" rows={[row]} highlight /></MemoryRouter>);
  expect(text()).toContain("Pay for delivery");
  expect(text()).not.toContain("Sign and upload");
});
