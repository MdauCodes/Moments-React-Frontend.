import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const createOrder = vi.fn();
const adminFetch = vi.fn();
const startMpesaStk = vi.fn();

vi.mock("@/services/commerceApi", () => ({ createOrder: (p: unknown) => createOrder(p), listCustomers: vi.fn() }));
const { ApiError, toastError } = vi.hoisted(() => ({
  ApiError: class extends Error {
    constructor(public status: number, message: string) {
      super(message);
    }
  },
  toastError: vi.fn(),
}));
vi.mock("@/services/adminApi", () => ({ adminFetch: (...a: unknown[]) => adminFetch(...a), ApiError, serverNow: () => 0 }));
vi.mock("sonner", () => ({ toast: { error: toastError, info: vi.fn(), success: vi.fn() } }));
vi.mock("@/services/orderStore", () => ({
  orderStore: {
    startMpesaStk: (...a: unknown[]) => startMpesaStk(...a),
    getPaymentStatus: vi.fn().mockResolvedValue({ status: "PENDING" }),
  },
}));
vi.mock("@/services/adminResources", () => ({
  adminResources: {
    products: { list: vi.fn().mockResolvedValue({ rows: [{ id: "p1", name: "Paper cup", basePrice: 10, sizes: ["8oz"] }] }) },
  },
}));
const { siteConfig } = vi.hoisted(() => ({
  siteConfig: { cbdHandDeliveryFeeKes: 100, cbdFreeDeliveryThresholdKes: 5000 },
}));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => siteConfig }));
vi.mock("@/lib/nairobiCbd", () => ({ isWithinNairobiCbd: () => true }));
vi.mock("@/components/AddressAutocompleteInput", () => ({
  AddressAutocompleteInput: ({ onSelect }: { onSelect: (a: unknown) => void }) => (
    <button type="button" onClick={() => onSelect({ description: "CBD", latitude: -1.28, longitude: 36.82, county: null })}>
      Pick address
    </button>
  ),
}));

import { AdminOrderCreateModal } from "./AdminOrderCreateModal";
import { adminResources } from "@/services/adminResources";

const reply = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
let linkStatus = "PENDING";
const linkPosts = () => adminFetch.mock.calls.filter((c) => c[0] === "/api/v1/admin/order-confirm-links");

beforeEach(() => {
  linkStatus = "PENDING";
  createOrder.mockReset().mockResolvedValue({ order: { id: "o1", reference: "MP-1" } });
  startMpesaStk.mockReset().mockResolvedValue({ success: true });
  adminFetch.mockReset().mockImplementation(async (path: string) => {
    if (path === "/api/v1/admin/order-confirm-links")
      return reply({ id: "L1", url: "https://momentspackaging.com/confirm/abc", expiresAt: null });
    if (path.startsWith("/api/v1/admin/order-confirm-links/")) return reply({ status: linkStatus, note: "staff note", answerNote: linkStatus === "CHANGES" ? "bigger cups" : null });
    return reply({ found: true, channel: "GOOGLE_ADS", campaign: "cups", clickedAt: null });
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const noop = () => {};

async function fill() {
  const view = render(<AdminOrderCreateModal open onClose={noop} />);
  fireEvent.change(screen.getByPlaceholderText("Contact name"), { target: { value: "Amina Wanjiru" } });
  fireEvent.change(screen.getByPlaceholderText("Phone (STK goes here)"), { target: { value: "0712345678" } });
  fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "a@example.com" } });
  fireEvent.click(screen.getByText("Pickup"));
  fireEvent.change(screen.getByPlaceholderText("Search products…"), { target: { value: "cup" } });
  fireEvent.click(await screen.findByText("Paper cup"));
  return view;
}

describe("staff order window", () => {
  it("asks for the single unit or a pack, and sends the same choice in the link and the order", async () => {
    vi.mocked(adminResources.products.list).mockResolvedValueOnce({
      rows: [{
        id: "p2", name: "Paper cup", basePrice: 10, individualSalesEnabled: true,
        pricingTiers: [
          { id: "t50", collectionName: "Packet of 50", collectionPrice: 400, enabled: true },
          { id: "off", collectionName: "Old pack", collectionPrice: 90, enabled: false },
        ],
      }],
    } as never);
    await fill();
    const pick = screen.getByLabelText("Pack for Paper cup") as HTMLSelectElement;
    expect(pick.value).toBe("");
    expect(screen.queryByText(/Old pack/)).toBeNull();
    fireEvent.click(screen.getByText("Send for confirmation"));
    fireEvent.click(screen.getByText("Create & send STK"));
    expect(toastError).toHaveBeenCalledWith("Choose the single unit or a pack for Paper cup");
    expect(linkPosts()).toHaveLength(0);
    expect(createOrder).not.toHaveBeenCalled();

    fireEvent.change(pick, { target: { value: "t50" } });
    screen.getByText(/Est\. subtotal .*400/);
    fireEvent.click(screen.getByText("Send for confirmation"));
    await screen.findByText("Waiting for the customer to answer.");
    const sent = JSON.parse(linkPosts()[0][1].body);
    expect(sent.items[0]).toMatchObject({ productId: "p2", tierId: "t50" });
    expect(sent.items[0].individual).toBeUndefined();
    fireEvent.click(screen.getByText("Create & send STK"));
    await waitFor(() => expect(createOrder).toHaveBeenCalled());
    expect(createOrder.mock.calls[0][0].items[0]).toMatchObject({ tierId: "t50" });
  });

  it("marks the single unit as chosen on purpose", async () => {
    vi.mocked(adminResources.products.list).mockResolvedValueOnce({
      rows: [{
        id: "p2", name: "Paper cup", basePrice: 10, individualSalesEnabled: true,
        pricingTiers: [{ id: "t50", collectionName: "Packet of 50", collectionPrice: 400, enabled: true }],
      }],
    } as never);
    await fill();
    fireEvent.change(screen.getByLabelText("Pack for Paper cup"), { target: { value: "single" } });
    fireEvent.click(screen.getByText("Create & send STK"));
    await waitFor(() => expect(createOrder).toHaveBeenCalled());
    expect(createOrder.mock.calls[0][0].items[0]).toMatchObject({ individual: true });
    expect(createOrder.mock.calls[0][0].items[0].tierId).toBeUndefined();
  });

  it("shows where a code came from and sends it with the order", async () => {
    await fill();
    fireEvent.change(screen.getByLabelText("How did the customer contact us?"), { target: { value: "WHATSAPP" } });
    fireEvent.change(screen.getByLabelText("WhatsApp code"), { target: { value: "(Ref: ab23cd)" } });
    await screen.findByText(/Source found: GOOGLE_ADS, campaign cups/);
    expect(adminFetch).toHaveBeenCalledWith("/api/v1/admin/marketing/contact-code/AB23CD");
    fireEvent.click(screen.getByText("Create & send STK"));
    await waitFor(() => expect(createOrder).toHaveBeenCalled());
    expect(createOrder.mock.calls[0][0]).toMatchObject({ contactVia: "WHATSAPP", whatsappCode: "AB23CD" });
    expect(createOrder.mock.calls[0][0].confirmLinkId).toBeUndefined();
  });

  it("makes one link, waits for the answer, locks the items and attaches it to the order", async () => {
    await fill();
    vi.useFakeTimers();
    const send = screen.getByText("Send for confirmation");
    await act(async () => {
      fireEvent.click(send);
      fireEvent.click(send);
    });
    expect(linkPosts()).toHaveLength(1);
    const sent = JSON.parse(linkPosts()[0][1].body);
    expect(sent).toMatchObject({ customerName: "Amina Wanjiru", phone: "+254712345678", deliveryFeeKes: 0 });
    expect(screen.getByText("Open WhatsApp to customer").getAttribute("href")).toContain("wa.me/254712345678?text=");

    linkStatus = "CONFIRMED";
    await act(() => vi.advanceTimersByTimeAsync(5000));
    screen.getByText("The customer confirmed this order. Items are locked.");
    expect((screen.getByPlaceholderText("Search products…") as HTMLInputElement).disabled).toBe(true);

    await act(async () => {
      fireEvent.click(screen.getByText("Create & send STK"));
    });
    expect(createOrder.mock.calls[0][0].confirmLinkId).toBe("L1");
    expect(createOrder.mock.calls[0][0].items).toEqual(sent.items);
  });

  it("drops an unanswered link when the items change", async () => {
    await fill();
    fireEvent.click(screen.getByText("Send for confirmation"));
    await screen.findByText("Waiting for the customer to answer.");
    fireEvent.change(screen.getByDisplayValue("1"), { target: { value: "3" } });
    expect(screen.queryByText("Waiting for the customer to answer.")).toBeNull();
    screen.getByText("Send for confirmation");
  });

  it("keeps what the customer wrote after staff change the items", async () => {
    await fill();
    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(screen.getByText("Send for confirmation"));
    });
    linkStatus = "CHANGES";
    await act(() => vi.advanceTimersByTimeAsync(5000));
    screen.getByText("bigger cups");
    fireEvent.change(screen.getByDisplayValue("1"), { target: { value: "3" } });
    screen.getByText("The customer wrote: bigger cups");
  });

  it("shows the store's refusal word for word", async () => {
    createOrder.mockRejectedValue(new ApiError(409, "Prices have changed since the customer confirmed. Send a new link."));
    await fill();
    fireEvent.click(screen.getByText("Create & send STK"));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        "Prices have changed since the customer confirmed. Send a new link.",
        expect.anything(),
      ),
    );
  });

  it.each([
    [100, 300, true],
    [300, 100, false],
  ])("asks for a new link only when the delivery fee went up (%s to %s)", async (before, after, warned) => {
    siteConfig.cbdHandDeliveryFeeKes = before;
    const view = await fill();
    fireEvent.click(screen.getByText("Courier (TumaBoda)"));
    fireEvent.click(screen.getByText("Pick address"));
    fireEvent.click(await screen.findByText("Hand delivery — our own team"));
    fireEvent.click(screen.getByText("Send for confirmation"));
    await screen.findByText("Waiting for the customer to answer.");
    siteConfig.cbdHandDeliveryFeeKes = after;
    view.rerender(<AdminOrderCreateModal open onClose={noop} />);
    expect(screen.queryByText(/fee is now higher than the customer confirmed/) !== null).toBe(warned);
  });

  it("makes one order on a double click", async () => {
    createOrder.mockImplementation(() => new Promise(() => {}));
    await fill();
    const create = screen.getByText("Create & send STK");
    act(() => {
      create.click();
      create.click();
    });
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it("does not offer a second order when only the M-Pesa prompt fails", async () => {
    startMpesaStk.mockRejectedValue(new Error("network"));
    await fill();
    fireEvent.click(screen.getByText("Create & send STK"));
    await screen.findByText(/The order was saved, but the M-Pesa prompt was not sent/);
    expect(screen.queryByText("Create & send STK")).toBeNull();
  });
});
