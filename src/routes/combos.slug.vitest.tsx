import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addCombo: vi.fn() }), useOptionalCart: () => null }));
vi.mock("@/components/combos/ComboSwapControl", () => ({ ComboSwapControl: () => null }));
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
    price: vi.fn(),
  },
}));

import ComboDetailPage from "./combos.$slug";

afterEach(cleanup);

describe("live combo page", () => {
  it("always shows what is inside, with photo, name, pack, and price each", async () => {
    render(<MemoryRouter initialEntries={["/combos/cafe"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>);
    const inside = await waitFor(() => screen.getByTestId("combo-inside"));
    expect(inside.textContent).toContain("See what's inside");
    expect(inside.textContent).toContain("Paper cup");
    expect(inside.textContent).toContain("2 packs, 100 pieces inside");
    expect(inside.textContent).toContain("1 piece");
    expect(inside.textContent).toMatch(/Ksh\s*300 a pack/);
    expect(screen.getAllByTestId("inside-price")).toHaveLength(2);
    expect(screen.getByTestId("inside-photo").getAttribute("src")).toBe("https://x/cup.jpg");
    expect(screen.getAllByTestId("inside-initial")).toHaveLength(1);
  });
});
