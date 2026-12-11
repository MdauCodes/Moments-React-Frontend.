import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addCombo: vi.fn() }), useOptionalCart: () => null }));
vi.mock("@/components/combos/ComboSwapControl", () => ({ ComboSwapControl: () => <span data-testid="swap-control" /> }));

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
vi.mock("@/services/comboApi", () => ({ comboApi: { detail: (...a: unknown[]) => detail(...a), price: vi.fn() } }));

import ComboDetailPage from "./combos.$slug";

afterEach(cleanup);
const open = () => render(<MemoryRouter initialEntries={["/combos/eco"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>);

describe("swap shows only where a swap really exists", () => {
  it("a take-it-as-it-is combo with no other choices shows no Swap at all", async () => {
    detail.mockResolvedValueOnce(detailWith([0, 0]));
    open();
    await waitFor(() => screen.getByTestId("combo-inside"));
    expect(screen.queryAllByTestId("swap-control")).toHaveLength(0);
    expect(screen.queryByTestId("fab-swap")).toBeNull();
    expect(document.getElementById("your-combo")?.textContent).toBe("Your combo");
  });

  it("only the product with other choices gets Swap", async () => {
    detail.mockResolvedValueOnce(detailWith([2, 0]));
    open();
    await waitFor(() => screen.getByTestId("combo-inside"));
    expect(screen.getAllByTestId("swap-control")).toHaveLength(1);
    expect(screen.getByTestId("fab-swap")).toBeTruthy();
  });
});
