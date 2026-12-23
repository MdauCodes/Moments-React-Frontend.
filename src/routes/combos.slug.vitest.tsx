import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addCombo: vi.fn() }), useOptionalCart: () => null }));
vi.mock("@/services/comboApi", () => ({
  comboApi: {
    detail: vi.fn(async () => ({
      combo: { id: "c1", slug: "cafe", name: "Cafe starter", kind: null, size: "SMALL", pictureUrl: null, price: 900, startingNormalTotal: 1000, percent: 10, saving: 100, version: 1, inStock: true },
      description: null, startsAt: null, endsAt: null, rules: [],
      items: [
        { comboItemId: "i1", productId: "p1", productName: "Paper cup", imageUrl: "https://x/cup.jpg", packQuantity: 50, packName: "Pack of 50", quantity: 2, unitPrice: 300, lineTotal: 600, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
        { comboItemId: "i2", productId: "p2", productName: "Lid", imageUrl: null, packQuantity: 1, packName: null, quantity: 1, unitPrice: 150, lineTotal: 150, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
      ],
    })),
    price: vi.fn(async () => ({ comboVersion: 1, result: { normalTotal: 1000, percent: 10, saving: 100, discount: 100, totalToPay: 900, sellable: true, lines: [], unavailableProducts: [] } })),
  },
}));

import ComboDetailPage from "./combos.$slug";
import { comboApi } from "@/services/comboApi";

afterEach(cleanup);

/** The editing controls are closed until asked for. */
const openControls = async () => {
  const b = await screen.findByTestId("change-items");
  if (b.getAttribute("aria-expanded") !== "true") fireEvent.click(b);
};

describe("live combo page", () => {
  it("always shows what is inside, with photo, name, pack, and price each", async () => {
    render(<MemoryRouter initialEntries={["/combos/cafe"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>);
    const inside = await waitFor(() => screen.getByTestId("combo-inside"));
    expect(inside.textContent).toContain("What's inside");
    expect(screen.getAllByTestId("inside-row")).toHaveLength(2);
    expect(screen.getAllByTestId("inside-price")).toHaveLength(2);
    expect(screen.getByTestId("inside-photo").getAttribute("src")).toContain("https://x/cup.jpg");
    await openControls();
    expect(screen.getAllByTestId("combo-row")).toHaveLength(2);
    expect(inside.textContent).toContain("Paper cup");
    expect(inside.textContent).toContain("Pack of 50 pieces for KSh 300 · 100 pieces in all");
    expect(screen.getAllByTestId("row-total")).toHaveLength(2);
    expect(screen.getByTestId("row-photo").getAttribute("src")).toContain("https://x/cup.jpg");
    expect(screen.getAllByTestId("swap-this")).toHaveLength(2);
  });

  const open = () => render(<MemoryRouter initialEntries={["/combos/cafe"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>);
  const price = comboApi.price as unknown as ReturnType<typeof vi.fn>;
  const okAnswer = { comboVersion: 1, result: { normalTotal: 1000, percent: 10, saving: 100, discount: 100, totalToPay: 900, sellable: true, lines: [], unavailableProducts: [] } };

  it("when pricing fails after an edit it hides the total, does not say out of stock, and Try again prices again", async () => {
    open();
    await openControls();
    price.mockRejectedValue(new Error("Request failed (500)"));
    fireEvent.click(screen.getByLabelText("One more Lid"));
    const box = await screen.findByTestId("combo-price-error", {}, { timeout: 5000 });
    expect(box.textContent).toContain("We could not work out the price. Please try again.");
    expect(document.body.textContent).not.toContain("out of stock");
    expect(screen.getByTestId("combo-inside").textContent).toContain("We could not work out the price.");
    expect(screen.queryByTestId("combo-price")).toBeNull();
    expect(screen.queryByTestId("save-badge")).toBeNull();
    expect(screen.getByTestId("add-to-cart-bar").textContent).toBe("Add to cart");
    price.mockResolvedValue(okAnswer);
    fireEvent.click(screen.getByTestId("price-retry"));
    await waitFor(() => expect(screen.queryByTestId("combo-price-error")).toBeNull());
    expect(screen.getByTestId("price-now").textContent).toBe("KSh 900");
  });

  it("shows the store's own reason when it says the combo cannot be bought", async () => {
    open();
    await openControls();
    price.mockResolvedValue({ ...okAnswer, canBuy: false, reason: "Only 3 Lid left." });
    fireEvent.click(screen.getByLabelText("One more Lid"));
    await waitFor(() => expect(document.body.textContent).toContain("Only 3 Lid left."), { timeout: 5000 });
    expect(document.body.textContent).not.toContain("A product is out of stock. Swap it to add this combo.");
    price.mockResolvedValue(okAnswer);
  });
});
