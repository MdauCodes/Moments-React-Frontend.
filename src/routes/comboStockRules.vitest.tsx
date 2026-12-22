import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/layouts/AdminLayout", async () => {
  const { createContext } = await import("react");
  return {
    AdminEmbeddedContext: createContext(false),
    AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  };
});
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addCombo: vi.fn() }), useOptionalCart: () => null }));
vi.mock("@/services/comboApi", () => ({
  comboApi: {
    detail: vi.fn(async () => ({
      combo: { id: "c1", slug: "cafe", name: "Cafe starter", kind: null, size: "SMALL", pictureUrl: null, price: 900, startingNormalTotal: 1000, percent: 10, saving: 100, version: 1, inStock: true, leftOut: ["Lid"] },
      description: null, startsAt: null, endsAt: null, rules: [], leftOut: ["Lid"],
      items: [
        { comboItemId: "i1", productId: "p1", productName: "Paper cup", imageUrl: null, packQuantity: 1, packName: null, quantity: 2, unitPrice: 300, lineTotal: 600, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [], autoSwappedFrom: "Kraft cup" },
      ],
    })),
    price: vi.fn(async () => ({ comboVersion: 1, result: { normalTotal: 1000, percent: 10, saving: 100, discount: 100, totalToPay: 900, sellable: true, lines: [], unavailableProducts: [] } })),
  },
}));

import AdminComboEditPage from "./_adminAuth.admin.combos.$id";
import AdminCombosIndexPage from "./_adminAuth.admin.combos.index";
import ComboDetailPage from "./combos.$slug";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";

function combo(over: Partial<AdminCombo> = {}): AdminCombo {
  return {
    id: "c1", slug: "cafe", name: "Cafe pack", description: null, businessKindId: null, businessKindName: null, size: "SMALL", mode: "FIXED",
    percentOff: 10, startsAt: null, endsAt: null, status: "ON", hidden: false, pictureId: "p1", pictureCurrent: true,
    version: 1, largestPercent: 20, createdAt: "", updatedAt: "", items: [
      { id: "s1", productId: "a", productName: "Pan", packQuantity: 1, packName: null, quantity: 1, allowOversell: false,
        replacements: [{ productId: "r", productName: "White pan", packQuantity: 1, packName: null, allowOversell: false }] },
      { id: "s2", productId: "b", productName: "Tray", packQuantity: 1, packName: null, quantity: 1, allowOversell: false, replacements: [] },
    ],
    ...over,
  };
}

function openAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/combos" element={<AdminCombosIndexPage />} />
        <Route path="/admin/combos/:id" element={<AdminComboEditPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.spyOn(adminComboApi, "kinds").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "get").mockResolvedValue(combo());
  vi.spyOn(adminComboApi, "list").mockResolvedValue([combo({ pictureUrl: "https://x/own.jpg" }), combo({ id: "c2", name: "Two", pictureUrl: null, imageUrls: ["https://x/a.jpg", "https://x/b.jpg"] })]);
  vi.spyOn(adminComboApi, "pictures").mockResolvedValue([
    { id: "p1", url: "https://x/own.jpg", status: "APPROVED", comboVersion: 1, current: true, costUsd: null, madeBy: null, approvedBy: null, approvedAt: null },
  ]);
  vi.spyOn(adminComboApi, "changes").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "neverList").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "tryIt").mockResolvedValue({ largestPercent: 20, result: { sellable: true, lines: [] } as never });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("staff oversell choice", () => {
  it("defaults to stop, and a change is saved as allowOversell on the item and the replacement", async () => {
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo());
    openAt("/admin/combos/c1?step=2");
    const primary = (await screen.findAllByTestId("oversell-choice"))[0] as HTMLSelectElement;
    expect(primary.value).toBe("stop");
    expect(primary.textContent).toContain("Keep selling (we restock fast)");
    fireEvent.change(primary, { target: { value: "keep" } });
    fireEvent.click(screen.getByRole("button", { name: "Change replacements for Pan" }));
    const both = screen.getAllByTestId("oversell-choice") as HTMLSelectElement[];
    fireEvent.change(both[1], { target: { value: "keep" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const item = update.mock.calls[0][1].items[0];
    expect(item.allowOversell).toBe(true);
    expect(item.replacements[0].allowOversell).toBe(true);
  });

  it("the check step names products sold beyond stock and products left out", async () => {
    vi.spyOn(adminComboApi, "get").mockResolvedValue(combo({ stock: { slots: [], wholeSetsInStock: null, notBuyable: [], leftOut: ["Lid"], beyondStock: ["Pan"] } }));
    openAt("/admin/combos/c1?step=5");
    expect((await screen.findByTestId("beyond-stock")).textContent).toContain("Pan");
    expect(screen.getByTestId("left-out").textContent).toContain("Lid");
  });
});

describe("staff combos list", () => {
  it("shows the combo thumbnail: own picture, else a collage of product photos", async () => {
    openAt("/admin/combos");
    const thumbs = await screen.findAllByTestId("combo-thumb");
    expect(thumbs).toHaveLength(2);
    expect(thumbs[0].querySelector("img")?.getAttribute("src")).toBe("https://x/own.jpg");
    expect(Array.from(thumbs[1].querySelectorAll("img")).map((i) => i.getAttribute("src"))).toEqual(["https://x/a.jpg", "https://x/b.jpg"]);
    expect(thumbs[1].querySelector("[data-testid=photo-initial]")).toBeNull();
  });
});

describe("customer combo page", () => {
  it("says what stands in for what, names what is left out, and shows no stock numbers", async () => {
    render(<MemoryRouter initialEntries={["/combos/cafe"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>);
    await screen.findByTestId("combo-inside");
    expect(screen.getByTestId("inside-note").textContent).toContain("In place of Kraft cup");
    fireEvent.click(screen.getByTestId("change-items"));
    expect(screen.getByTestId("row-note").textContent).toContain("In place of Kraft cup");
    expect(screen.getByTestId("left-out").textContent).toBe("Left out for now: Lid. The price already takes it off.");
    expect(document.body.textContent).not.toMatch(/\d+ (left|in stock|units)|in stock:|sets? in stock|only \d+/i);
  });
});
