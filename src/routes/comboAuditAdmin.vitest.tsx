import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: null }) }));
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/layouts/AdminLayout", async () => {
  const { createContext } = await import("react");
  return { AdminEmbeddedContext: createContext(false), AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));

import AdminComboEditPage from "./_adminAuth.admin.combos.$id";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";
import { pointsBase, totalDiffers } from "@/lib/combos";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const combo = (): AdminCombo => ({
  id: "c1", slug: "cafe", name: "Cafe pack", description: null, businessKindId: null, businessKindName: null, size: "SMALL", mode: "FIXED",
  percentOff: 10, startsAt: null, endsAt: null, status: "ON", hidden: false, pictureId: "p1", pictureCurrent: true,
  version: 1, largestPercent: 20, createdAt: "", updatedAt: "", items: [
    { id: "s1", productId: "a", productName: "Pan", packQuantity: 1, packName: null, quantity: 1, allowOversell: false,
      replacements: [{ productId: "r", productName: "Tray", packQuantity: 1, packName: null, allowOversell: false }] },
  ],
} as unknown as AdminCombo);

describe("staff combo editor remove buttons", () => {
  beforeEach(() => {
    vi.spyOn(adminComboApi, "kinds").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "pictures").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "changes").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "neverList").mockResolvedValue([]);
    vi.spyOn(adminComboApi, "tryIt").mockResolvedValue({ largestPercent: 20, result: { sellable: true, lines: [] } as never });
    vi.spyOn(adminComboApi, "get").mockResolvedValue(combo());
  });

  it("the product remover is a button with the words Remove product", async () => {
    render(<MemoryRouter initialEntries={["/admin/combos/c1?step=2"]}><Routes><Route path="/admin/combos/:id" element={<AdminComboEditPage />} /></Routes></MemoryRouter>);
    const btn = await screen.findByRole("button", { name: /Remove product Pan/ });
    expect(btn.textContent).toBe("Remove product");
  });
});

describe("points and the M-Pesa amount", () => {
  it("points are taken against the lines outside combos plus delivery less the promo, never the combos", () => {
    expect(pointsBase(1000, 200, 100)).toBe(1100);
  });
  it("a different store total is caught, a matching one (to the shilling) is not", () => {
    expect(totalDiffers(2000, 2000)).toBe(false);
    expect(totalDiffers(2000, 2000.3)).toBe(false);
    expect(totalDiffers(2000, 1900)).toBe(true);
    expect(totalDiffers(2000, null)).toBe(false);
  });
});
