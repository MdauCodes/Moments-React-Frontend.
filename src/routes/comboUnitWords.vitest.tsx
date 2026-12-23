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
        { comboItemId: "i1", productId: "p1", productName: "Paper cup", imageUrl: null, packQuantity: 20, packName: "Carton of 20", unit: "PKT", quantity: 3, unitPrice: 300, lineTotal: 900, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
        { comboItemId: "i2", productId: "p2", productName: "Lid", imageUrl: null, packQuantity: 1, packName: null, unit: "PKT", quantity: 1, unitPrice: 195, lineTotal: 195, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
      ],
    })),
    swaps: vi.fn(async () => [
      { productId: "p3", productName: "Plastic cup", imageUrl: null, packQuantity: 1, packName: null, unit: "PCS", unitPrice: 5, inStock: true, getsDiscount: true, match: null, position: null, comboTotalToPay: null },
    ]),
    price: vi.fn(async () => ({ comboVersion: 1, result: { normalTotal: 1000, percent: 10, saving: 100, discount: 100, totalToPay: 900, sellable: true, lines: [], unavailableProducts: [] } })),
  },
}));

import ComboDetailPage from "./combos.$slug";

afterEach(cleanup);

const open = () => render(<MemoryRouter initialEntries={["/combos/cafe"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>);

/** The editing controls are closed until asked for. */
const openControls = async () => {
  const b = await screen.findByTestId("change-items");
  if (b.getAttribute("aria-expanded") !== "true") fireEvent.click(b);
};

describe("combo page unit words", () => {
  it("says packets for a product sold by the packet", async () => {
    open();
    await openControls();
    const table = await waitFor(() => screen.getByTestId("combo-products"));
    expect(table.textContent).toContain("Carton of 20 packets for KSh 300");
    expect(table.textContent).toContain("60 packets in all");
    expect(table.textContent).toContain("KSh 195 a packet");
    expect(table.textContent).not.toContain("pieces");
  });

  it("after a swap to a PCS product the words change to that product's unit", async () => {
    open();
    await openControls();
    await waitFor(() => screen.getByTestId("combo-products"));
    fireEvent.click(screen.getAllByTestId("swap-this")[1]);
    const option = await screen.findByTestId("swap-option");
    expect(option.textContent).toContain("each");
    fireEvent.click(option);
    await waitFor(() => expect(screen.getByTestId("combo-products").textContent).toContain("Plastic cup"));
    const text = screen.getByTestId("combo-products").textContent ?? "";
    expect(text).toContain("KSh 5 each");
    expect(text).not.toContain("KSh 195 a packet");
    expect(text).toContain("Carton of 20 packets");
  });
});
