import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/layouts/AdminLayout", async () => {
  const { createContext } = await import("react");
  return { AdminEmbeddedContext: createContext(false), AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/RewardDeliveryBanners", () => ({ RewardDeliveryBanners: () => null, REWARD_BANNER_SPACER_CLASS: "" }));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/LidSuggestions", () => ({ LidSuggestions: () => null }));
vi.mock("@/components/combos/ComboSwapControl", () => ({ ComboSwapControl: () => null }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ user: null }) }));

const cart = vi.hoisted(() => {
  const group = {
    id: "g1", comboId: "c1", slug: "cafe", name: "Cafe starter", pictureUrl: null, revision: 1, comboVersion: 1, offerChanged: false,
    available: true, unavailableReason: null, unavailableMessage: null, leftOut: ["Lid"], result: null,
    lines: [{ id: "l1", productId: "p1", productName: "Cup", primaryImageUrl: "https://x/cup.jpg", quantity: 1, lineTotal: 100, comboItemId: "i1", purchasable: true }],
  };
  return {
    value: {
      items: [], combos: [group], comboTotal: 100, cartTotal: 100, cartLoading: false,
      refreshCart: () => {}, replaceComboLines: () => {}, removeCombo: () => {}, updateQuantity: () => {}, removeItem: () => {},
    },
  };
});
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cart.value }));

const ORDER = vi.hoisted(() => ({
  id: "o1", reference: "R1", status: "PENDING_PAYMENT", paymentStatus: "PENDING", subtotal: 300, shippingFee: 0, total: 300,
  items: [
    { productId: "a", name: "Cup", qty: 1, unitPrice: 100, lineTotal: 100, orderComboId: "oc1", comboName: "Cafe starter", comboPictureUrl: null, comboImageUrls: ["https://x/1.jpg", "https://x/2.jpg"] },
    { productId: "b", name: "Lid", qty: 1, unitPrice: 50, lineTotal: 50, orderComboId: "oc1", comboName: "Cafe starter", comboPictureUrl: null, comboImageUrls: ["https://x/1.jpg", "https://x/2.jpg"] },
    { productId: "c", name: "Straw", qty: 1, unitPrice: 150, lineTotal: 150 },
  ],
}));
vi.mock("@/services/commerceApi", async (orig) => ({ ...(await orig<typeof import("@/services/commerceApi")>()), getOrder: async () => ({ order: ORDER, source: "live" }) }));

import CartPage from "./cart";
import OrderPage from "./_adminAuth.admin.orders.$id";
import { groupOrderLines } from "@/lib/combos";

afterEach(cleanup);

describe("cart combo group", () => {
  it("shows the left out line from the store", () => {
    render(<MemoryRouter><CartPage /></MemoryRouter>);
    expect(screen.getByTestId("cart-left-out").textContent).toBe("Left out for now: Lid. The price already takes it off.");
  });
});

describe("staff order combo lines", () => {
  it("groups lines by combo", () => {
    const g = groupOrderLines(ORDER.items);
    expect(g.map((x) => x.lines.length)).toEqual([2, 1]);
    expect(g[0].combo?.name).toBe("Cafe starter");
    expect(g[1].combo).toBeNull();
  });

  it("the order screen puts the combo lines under the combo name with a collage thumbnail", async () => {
    render(<MemoryRouter initialEntries={["/admin/orders/o1"]}><Routes><Route path="/admin/orders/:id" element={<OrderPage />} /></Routes></MemoryRouter>);
    const head = await screen.findByTestId("order-combo-group");
    expect(head.textContent).toContain("Combo: Cafe starter");
    expect(Array.from(head.querySelectorAll("img")).map((i) => i.getAttribute("src"))).toEqual(["https://x/1.jpg", "https://x/2.jpg"]);
    expect(screen.getAllByTestId("order-combo-group")).toHaveLength(1);
  });
});
