import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const order = vi.hoisted(() => ({
  reference: "ORD-1", status: "DELIVERED", statusV2: null, fulfillmentType: "DELIVERY", total: 1000, subtotal: 1000, shippingFee: 0,
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), items: [], trackingEvents: [],
}));
let resolveRefund: (v: unknown) => void = () => {};
const getForOrder = vi.fn();
vi.mock("@/services/orderStore", () => ({ orderStore: { getMine: vi.fn().mockResolvedValue({ order }) } }));
vi.mock("@/services/refundStore", () => ({
  refundStore: { getForOrder: (...a: unknown[]) => getForOrder(...a) },
  refundEligibility: () => ({ eligible: true, daysRemaining: 10 }),
  cancelOption: () => ({ kind: "none" }),
}));
vi.mock("@/services/orderReviewStore", () => ({ orderReviewStore: { getForOrder: vi.fn().mockResolvedValue(null) } }));
vi.mock("@/components/dashboard/DashboardPageShell", () => ({ DashboardPageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/PrintReceipt", () => ({ PrintReceipt: () => null }));
vi.mock("@/components/OutsideHoursNotice", () => ({ OutsideHoursNotice: () => null }));
vi.mock("@/components/GoogleReviewPrompt", () => ({ GoogleReviewPrompt: () => null }));
vi.mock("@/components/RefundRequestCard", () => ({ RefundRequestCard: () => <div>existing request</div> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addItem: vi.fn() }) }));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ companyPhone: "0700", whatsappNumber: "254700000000" }) }));
vi.mock("@/contexts/AuthContext", () => ({ authFetch: vi.fn(), getAccessToken: () => "t" }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import OrderDetailPage from "@/routes/account.orders.$reference";

const page = () => render(
  <MemoryRouter initialEntries={["/account/orders/ORD-1?help=return"]}>
    <Routes><Route path="/account/orders/:reference" element={<OrderDetailPage />} /></Routes>
  </MemoryRouter>,
);
afterEach(() => { cleanup(); getForOrder.mockReset(); });

describe("account order page, help=return", () => {
  it("waits for the refund lookup before opening the form", async () => {
    getForOrder.mockReturnValue(new Promise((r) => { resolveRefund = r; }));
    page();
    await screen.findByText("ORD-1");
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("Request a replacement or store credit")).toBeNull();
    resolveRefund(null);
    await screen.findByText("Request a replacement or store credit");
  });

  it("never opens the form when a request already exists", async () => {
    getForOrder.mockResolvedValue({ id: "r1", status: "PENDING", reason: "x" });
    page();
    await screen.findByText("existing request");
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("Request a replacement or store credit")).toBeNull();
  });
});
