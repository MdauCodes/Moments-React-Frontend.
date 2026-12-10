import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/layouts/AdminLayout", async () => {
  const { createContext } = await import("react");
  return {
    AdminEmbeddedContext: createContext(false),
    AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  };
});
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: null }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

import AdminComboEditPage from "./_adminAuth.admin.combos.$id";
import AdminCombosIndexPage from "./_adminAuth.admin.combos.index";
import { adminComboApi, type AdminCombo, type ComboVisibility } from "@/services/adminComboApi";
import { toast } from "sonner";

const SCHEDULED: ComboVisibility = {
  state: "SCHEDULED", startsAt: "2026-12-10T06:00:00Z", endsAt: null,
  sentence: "On, but customers see it only from Thu 10 Dec, 09:00", reasons: [],
};
const LIVE: ComboVisibility = { state: "LIVE", startsAt: null, endsAt: null, sentence: "Live now: customers can see and buy it", reasons: [] };

function combo(over: Partial<AdminCombo> = {}): AdminCombo {
  return {
    id: "c1", slug: "cafe", name: "Cafe pack", description: null, businessKindId: null, businessKindName: null, size: "SMALL", mode: "FIXED",
    percentOff: 10, startsAt: "2026-12-10T06:00:00Z", endsAt: null, status: "ON", hidden: false, pictureId: "p1", pictureCurrent: true,
    version: 1, largestPercent: 20, createdAt: "", updatedAt: "", hasWarnings: false, warnings: [],
    items: [
      { id: "s1", productId: "a", productName: "Kraft loaf paper pan", packQuantity: 50, packName: "Pack of 50", quantity: 1,
        replacements: [{ productId: "r", productName: "White pan", packQuantity: 1, packName: null }] },
      { id: "s2", productId: "b", productName: "Pan HD black spoon", packQuantity: 1, packName: null, quantity: 1, replacements: [] },
    ],
    visibility: SCHEDULED,
    stock: {
      wholeSetsInStock: 2, notBuyable: [],
      slots: [
        { itemId: "s1", position: 0, unitsNeeded: 50, wholeCombos: 2, limitNote: "Only 2 full combos possible: Kraft loaf paper pan has 2 packs",
          primary: { productId: "a", productName: "Kraft loaf paper pan", packQuantity: 50, stockStatus: "LOW_STOCK", units: 100, unitsNeeded: 50, wholeCombos: 2, label: "Low: 100 left", enough: true },
          replacements: [{ productId: "r", productName: "White pan", packQuantity: 1, stockStatus: "OUT_OF_STOCK", units: 0, unitsNeeded: 1, wholeCombos: 0, label: "Out of stock", enough: false }] },
        { itemId: "s2", position: 1, unitsNeeded: 1, wholeCombos: 900, limitNote: null,
          primary: { productId: "b", productName: "Pan HD black spoon", packQuantity: 1, stockStatus: "IN_STOCK", units: 900, unitsNeeded: 1, wholeCombos: 900, label: "In stock", enough: true },
          replacements: [] },
      ],
    },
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
  vi.spyOn(adminComboApi, "pictures").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "changes").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "neverList").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "tryIt").mockResolvedValue({
    largestPercent: 20, notSellable: ["Pan HD black spoon is out of stock"],
    result: { sellable: false, normalTotal: 100, startingTotal: 100, percent: 10, cappedByLimit: false, discount: 10, totalToPay: 90, saving: 10, lines: [] } as never,
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("combo editor says why customers do not see or cannot buy it", () => {
  it("header shows the chip and the sentence on every step", async () => {
    openAt("/admin/combos/c1?step=1");
    expect(await screen.findByTestId("combo-visibility-chip")).toHaveProperty("textContent", "Scheduled");
    expect(screen.getByTestId("combo-visibility-sentence").textContent).toBe("On, but customers see it only from Thu 10 Dec, 09:00");
  });

  it("step 2 shows stock badges, for replacements too, and the note on the slot that limits the combo", async () => {
    openAt("/admin/combos/c1?step=2");
    await screen.findByText("Kraft loaf paper pan");
    const badges = screen.getAllByTestId("stock-badge").map((b) => b.textContent);
    expect(badges).toEqual(["Low: 100 left", "In stock"]);
    expect(screen.getByTestId("slot-limit-note").textContent).toBe("Only 2 full combos possible: Kraft loaf paper pan has 2 packs");
    fireEvent.click(screen.getByRole("button", { name: "Change replacements for Kraft loaf paper pan" }));
    expect(screen.getByTestId("replacement-stock-badge").textContent).toBe("Out of stock");
  });

  it("step 5 names why it cannot be sold, one per line, and offers Start now", async () => {
    openAt("/admin/combos/c1?step=5");
    const list = await screen.findByTestId("not-sellable");
    expect(within(list).getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Pan HD black spoon is out of stock"]);
    expect(screen.queryByText(/No, a product is out of stock/)).toBeNull();
    const top = screen.getByTestId("check-visibility");
    expect(within(top).getByTestId("combo-visibility-sentence").textContent).toContain("only from Thu 10 Dec, 09:00");
    expect(within(top).getByRole("button", { name: "Start now" })).toBeTruthy();
  });

  it("Start now asks first, then saves the start as now", async () => {
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo({ startsAt: new Date().toISOString(), visibility: LIVE }));
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    openAt("/admin/combos/c1?step=5");
    const button = await screen.findByRole("button", { name: "Start now" });

    fireEvent.click(button);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();

    const before = Date.now();
    fireEvent.click(button);
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const sent = update.mock.calls[0][1];
    expect(Math.abs(new Date(sent.startsAt as string).getTime() - before)).toBeLessThan(5000);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Started. Live now: customers can see and buy it."));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Start now" })).toBeNull());
  });

  it("switching on that ends up scheduled says so, not just On", async () => {
    vi.spyOn(adminComboApi, "get").mockResolvedValue(combo({ status: "OFF", visibility: { ...SCHEDULED, state: "OFF", sentence: "Off: customers cannot see it" } }));
    vi.spyOn(adminComboApi, "setStatus").mockResolvedValue(combo());
    openAt("/admin/combos/c1?step=5");
    fireEvent.click(await screen.findByRole("switch", { name: "Combo switched on" }));
    expect((await screen.findByTestId("status-note")).textContent)
      .toBe("Switched on, but not live: On, but customers see it only from Thu 10 Dec, 09:00.");
    expect(toast.warning).toHaveBeenCalled();
  });

  it("a refused switch on gives the store's reasons", async () => {
    vi.spyOn(adminComboApi, "get").mockResolvedValue(combo({ status: "OFF", visibility: { ...SCHEDULED, state: "OFF", sentence: "Off: customers cannot see it" } }));
    vi.spyOn(adminComboApi, "setStatus").mockRejectedValue(new Error("This combo cannot be switched on: the end date has already passed."));
    openAt("/admin/combos/c1?step=5");
    fireEvent.click(await screen.findByRole("switch", { name: "Combo switched on" }));
    expect(await screen.findByText("Not switched on: the end date has already passed.")).toBeTruthy();
  });

  it("the switch asks before switching a live combo off, and cancel leaves it on", async () => {
    vi.spyOn(adminComboApi, "get").mockResolvedValue(combo());
    const set = vi.spyOn(adminComboApi, "setStatus").mockResolvedValue(combo({ status: "OFF" }));
    const ask = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    openAt("/admin/combos/c1?step=5");
    const sw = await screen.findByRole("switch", { name: "Combo switched on" });
    expect(sw.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(sw);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(set).not.toHaveBeenCalled();
    fireEvent.click(sw);
    await vi.waitFor(() => expect(set).toHaveBeenCalledWith("c1", "OFF"));
  });
});

describe("combos list", () => {
  it("has a column with what customers see", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue([combo()]);
    openAt("/admin/combos");
    expect(await screen.findByText("Customers see")).toBeTruthy();
    expect((await screen.findByTestId("combo-visibility-chip")).textContent).toBe("Scheduled");
    expect(screen.getByTestId("combo-visibility-sentence").textContent).toBe("On, but customers see it only from Thu 10 Dec, 09:00");
  });
});
