import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

const cart = vi.hoisted(() => {
  const line = (id: string, productId: string, productName: string, quantity: number, comboItemId: string) =>
    ({ id, productId, productName, primaryImageUrl: "", quantity, lineTotal: quantity * 10, comboItemId, packQuantity: 1, purchasable: true });
  const group = (id: string, slug: string, qty: number) => ({
    id, comboId: id, slug, name: `Combo ${slug}`, pictureUrl: null, revision: 1, comboVersion: 1, offerChanged: false, available: true,
    unavailableReason: null, unavailableMessage: null, leftOut: [],
    result: { mode: "FLEXIBLE", normalTotal: 11200, startingTotal: 11200, percent: 10, cappedByLimit: false, discount: 1120, totalToPay: 10080, saving: 1120, lines: [], sellable: true, unavailableProducts: [] },
    lines: [line(`${id}a`, "p1", "Containers", qty, "i1"), line(`${id}b`, "p2", "Sauce", 50, "i2")],
  });
  return {
    value: {
      items: [], combos: [group("g1", "edited", 45), group("g2", "same", 50), group("g3", "fixed", 45)], comboTotal: 100, cartTotal: 100, cartLoading: false,
      refreshCart: () => {}, replaceComboLines: () => {}, removeCombo: () => {}, updateQuantity: () => {}, removeItem: () => {},
    },
  };
});
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cart.value }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ user: null }) }));

vi.mock("@/services/comboApi", () => ({
  comboApi: {
    detail: vi.fn(async (slug: string) => ({
      combo: { id: slug, slug, name: slug, kind: null, size: "SMALL", pictureUrl: null, percent: 10, version: 1, inStock: true, editable: slug !== "fixed", lowestValue: 10000, fromValue: 10000 },
      description: null, startsAt: null, endsAt: null, rules: [],
      items: [
        { comboItemId: "i1", productId: "p1", productName: "Containers", imageUrl: null, packQuantity: 1, packName: null, quantity: 50, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
        { comboItemId: "i2", productId: "p2", productName: "Sauce", imageUrl: null, packQuantity: 1, packName: null, quantity: 50, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
      ],
    })),
  },
}));

import CartPage from "./cart";
import AdminComboEditPage from "./_adminAuth.admin.combos.$id";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("cart, edited combo", () => {
  it("an editable combo that differs from its start says Edited, still a combo, and links to Edit combo", async () => {
    render(<MemoryRouter><CartPage /></MemoryRouter>);
    const cards = screen.getAllByTestId("cart-combo");
    await waitFor(() => expect(cards[0].querySelector('[data-testid="cart-edited"]')).not.toBeNull());
    expect(cards[0].querySelector('[data-testid="cart-edited"]')!.textContent).toContain("Edited, still a combo, 10% off");
    expect(cards[0].querySelector('[data-testid="cart-was"]')!.textContent).toBe("Was 50");
    const link = cards[0].querySelector('[data-testid="cart-edit-combo"]') as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/combos/edited?cart=g1");
    expect(cards[0].textContent).toContain("Value stays at or above KES 10,000.");
    // same as its start: editable but not edited. A combo staff made fixed: nothing new.
    await waitFor(() => expect(cards[1].querySelector('[data-testid="cart-edit-combo"]')).not.toBeNull());
    expect(cards[1].querySelector('[data-testid="cart-edited"]')).toBeNull();
    expect(cards[2].querySelector('[data-testid="cart-edit-combo"]')).toBeNull();
    expect(cards[2].querySelector('[data-testid="cart-edited"]')).toBeNull();
  });
});

function combo(over: Partial<AdminCombo> = {}): AdminCombo {
  return {
    id: "c1", slug: "cafe", name: "Cafe pack", description: null, businessKindId: null, businessKindName: null, size: "SMALL", mode: "FIXED",
    percentOff: 10, startsAt: null, endsAt: null, status: "ON", hidden: false, pictureId: "p1", pictureCurrent: true,
    version: 1, largestPercent: 20, createdAt: "", updatedAt: "", items: [
      { id: "s1", productId: "a", productName: "Pan", packQuantity: 1, packName: null, quantity: 1, allowOversell: false, replacements: [] },
      { id: "s2", productId: "b", productName: "Tray", packQuantity: 1, packName: null, quantity: 1, allowOversell: false, replacements: [] },
    ],
    ...over,
  };
}

describe("staff offer step", () => {
  beforeEach(() => {
    vi.spyOn(adminComboApi, "kinds").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "pictures").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "changes").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "neverList").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "tryIt").mockResolvedValue({ largestPercent: 20, result: { sellable: true, lines: [] } as never });
  });
  const openOffer = () => render(<MemoryRouter initialEntries={["/admin/combos/c1?step=3"]}><Routes><Route path="/admin/combos/:id" element={<AdminComboEditPage />} /></Routes></MemoryRouter>);

  it("answering Yes with a lowest value sends FLEXIBLE and minValue", async () => {
    vi.spyOn(adminComboApi, "get").mockResolvedValue(combo({ stock: { slots: [], wholeSetsInStock: null, notBuyable: [], startingValue: 11200 } }));
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo());
    openOffer();
    fireEvent.click(await screen.findByLabelText("Yes, if it stays above a lowest value"));
    expect(screen.getByText("Customers can change products and amounts but the combo value cannot go below this")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Lowest combo value (KES)"), { target: { value: "10000" } });
    const check = screen.getByTestId("min-check");
    expect(check.getAttribute("data-state")).toBe("ok");
    fireEvent.change(screen.getByLabelText("Lowest combo value (KES)"), { target: { value: "12000" } });
    expect(screen.getByTestId("min-check").getAttribute("data-state")).toBe("below");
    expect(screen.getByTestId("min-check").textContent).toBe("Its starting products come to KES 11,200, below the lowest value KES 12,000");
    fireEvent.change(screen.getByLabelText("Lowest combo value (KES)"), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1].mode).toBe("FLEXIBLE");
    expect(update.mock.calls[0][1].minValue).toBe(10000);
  }, 20000);

  it("the default answer, No, keeps sending FIXED with no lowest value", async () => {
    vi.spyOn(adminComboApi, "get").mockResolvedValue(combo());
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo());
    openOffer();
    expect(((await screen.findByLabelText("No, it stays as it is")) as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByLabelText("Lowest combo value (KES)")).toBeNull();
    fireEvent.change(screen.getByLabelText("Percent off"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1].mode).toBe("FIXED");
    expect(update.mock.calls[0][1].minValue).toBeNull();
  });
});
