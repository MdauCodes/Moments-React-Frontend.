import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addCombo: vi.fn() }), useOptionalCart: () => null }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() }) }));

const item = (id: string, name: string) => ({ comboItemId: id, productId: `p-${id}`, productName: name, imageUrl: null, packQuantity: 1, packName: null, quantity: 1, unitPrice: 100, lineTotal: 100, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] });
const detailWith = (counts: number[]) => ({
  combo: {
    id: "c1", slug: "eco", name: "Eco starter", kind: null, size: "SMALL", mode: "FIXED", pictureUrl: null, price: 190, startingNormalTotal: 200, percent: 5, saving: 10, version: 1, inStock: true,
    itemsPreview: counts.map((n, i) => ({ name: `Item ${i}`, quantity: 1, replacementCount: n, productId: `p-i${i}` })),
  },
  description: null, startsAt: null, endsAt: null, rules: ["Take it as it is."],
  items: counts.map((_, i) => item(`i${i}`, `Item ${i}`)),
});

const detail = vi.fn();
const swaps = vi.fn();
vi.mock("@/services/comboApi", () => ({ comboApi: { detail: (...a: unknown[]) => detail(...a), price: vi.fn(async () => ({ comboVersion: 1, result: { normalTotal: 1000, percent: 10, saving: 100, discount: 100, totalToPay: 900, sellable: true, lines: [], unavailableProducts: [] } })), swaps: (...a: unknown[]) => swaps(...a) } }));

import ComboDetailPage from "./combos.$slug";

afterEach(() => { cleanup(); vi.mocked(toast).mockClear(); });
const open = () => render(<MemoryRouter initialEntries={["/combos/eco"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>);

/** The editing controls are closed until asked for. */
const openControls = async () => {
  const b = await screen.findByTestId("change-items");
  if (b.getAttribute("aria-expanded") !== "true") fireEvent.click(b);
};

describe("Swap this shows on every row; a friendly toast when there is nothing to swap for", () => {
  it("a take-it-as-it-is combo with no other choices still shows Swap this, and says so kindly", async () => {
    detail.mockResolvedValueOnce(detailWith([0, 0]));
    swaps.mockResolvedValue([]);
    open();
    await openControls();
    expect(screen.getAllByTestId("swap-this")).toHaveLength(2);
    expect(document.getElementById("your-combo")?.textContent).toBe("What's inside");
    fireEvent.click(screen.getAllByTestId("swap-this")[0]);
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Nothing to swap for this one yet. It is our best pick."));
    expect(screen.queryByTestId("swap-option")).toBeNull();
  });

  it("the product with other choices opens a sheet of options instead of the toast", async () => {
    detail.mockResolvedValueOnce(detailWith([2, 0]));
    swaps.mockResolvedValue([{ productId: "alt", productName: "Alt item", packQuantity: 1, packName: null, imageUrl: null, unitPrice: 800, inStock: true, getsDiscount: true }]);
    open();
    await openControls();
    expect(screen.getAllByTestId("swap-this")).toHaveLength(2);
    fireEvent.click(screen.getAllByTestId("swap-this")[0]);
    await waitFor(() => expect(screen.getAllByTestId("swap-option")).toHaveLength(1));
    expect(screen.getByTestId("swap-difference").textContent).toBe("KSh 700 more");
    expect(toast).not.toHaveBeenCalled();
  });
});
