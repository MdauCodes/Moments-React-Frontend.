import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const auth = { isAdmin: true };
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/layouts/AdminLayout", () => ({ AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/admin/combos/ComboHostTools", () => ({ ComboHostTools: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

import AdminCombosIndexPage from "./_adminAuth.admin.combos.index";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";
import { ApiError } from "@/services/adminApi";
import { toast } from "sonner";

function combo(over: Partial<AdminCombo> = {}): AdminCombo {
  return {
    id: "c1", slug: "cafe", name: "Cafe pack", description: null, businessKindId: null, businessKindName: "Cafe", size: "SMALL", mode: "FIXED",
    percentOff: 10, startsAt: null, endsAt: null, status: "DRAFT", hidden: false, pictureId: "p1", pictureCurrent: true,
    version: 1, largestPercent: 20, createdAt: "2026-01-01", updatedAt: "", hasWarnings: false, warnings: [],
    items: [
      { id: "s1", productId: "a", productName: "A", packQuantity: 1, packName: null, quantity: 1, replacements: [] },
      { id: "s2", productId: "b", productName: "B", packQuantity: 1, packName: null, quantity: 1, replacements: [] },
    ],
    ...over,
  };
}

function open() {
  render(
    <MemoryRouter initialEntries={["/admin/combos"]}>
      <Routes>
        <Route path="/admin/combos" element={<AdminCombosIndexPage />} />
        <Route path="/admin/combos/:id" element={<div>edit page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}
const rowsOf = () => screen.queryAllByTestId(/^combo-row-/);

beforeEach(() => {
  auth.isAdmin = true;
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("staff combos list", () => {
  const three = () => [
    combo({ id: "a", name: "Alpha", slug: "alpha", status: "ON" }),
    combo({ id: "b", name: "Bravo", slug: "bravo", status: "DRAFT", businessKindName: "Bakery" }),
    combo({ id: "c", name: "Charlie", slug: "charlie", status: "OFF", mode: "FLEXIBLE", minValue: 5000 }),
  ];

  it("shows counts, filters by chip and by search", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue(three());
    open();
    await screen.findByText("Alpha");
    expect(screen.getByTestId("chip-ALL").textContent).toBe("All (3)");
    expect(screen.getByTestId("chip-ON").textContent).toBe("Live (1)");
    fireEvent.click(screen.getByTestId("chip-DRAFT"));
    expect(rowsOf()).toHaveLength(1);
    expect(screen.getByText("Bravo")).toBeTruthy();
    fireEvent.click(screen.getByTestId("chip-ALL"));
    fireEvent.change(screen.getByLabelText("Search combos"), { target: { value: "bakery" } });
    expect(rowsOf()).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Search combos"), { target: { value: "zzz" } });
    expect(screen.getByText(/No combos match/)).toBeTruthy();
    fireEvent.click(within(screen.getByText(/No combos match/).parentElement!).getByText("Clear search and filters"));
    expect(rowsOf()).toHaveLength(3);
  });

  it("Switch ON is disabled with reasons when not ready", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue([combo({ pictureId: null, items: [] })]);
    open();
    const b = (await screen.findByText("Switch ON")).closest("button")!;
    expect(b.disabled).toBe(true);
    expect(b.title).toContain("A combo needs at least two products.");
    expect(screen.getByTestId("combo-ready").textContent).toContain("Needs:");
  });

  it("a missing picture is a note, not a block, like the store and the edit page", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue([combo({ pictureId: null })]);
    open();
    const b = (await screen.findByText("Switch ON")).closest("button")!;
    expect(b.disabled).toBe(false);
    expect(screen.getByTestId("combo-ready").textContent).toContain("Ready to switch on");
    expect(screen.getByTestId("combo-notes").textContent).toContain("No approved picture yet.");
  });

  it("Switch ON and OFF call the status API after confirm", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue([combo({ id: "a", name: "Alpha" }), combo({ id: "b", name: "Bravo", status: "ON" })]);
    const set = vi.spyOn(adminComboApi, "setStatus").mockResolvedValue(combo({ status: "ON" }));
    open();
    fireEvent.click((await screen.findByText("Switch ON")).closest("button")!);
    expect(window.confirm).toHaveBeenCalledWith("Switch Alpha on? Customers will see it now.");
    await waitFor(() => expect(set).toHaveBeenCalledWith("a", "ON"));
    fireEvent.click(screen.getByText("Switch OFF").closest("button")!);
    expect(window.confirm).toHaveBeenCalledWith("Switch Bravo off? Customers will stop seeing it and carts holding it will be told.");
    await waitFor(() => expect(set).toHaveBeenCalledWith("b", "OFF"));
  });

  it("Copy combo calls copyCombo and opens the new combo", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue([combo()]);
    const copy = vi.spyOn(adminComboApi, "copyCombo").mockResolvedValue(combo({ id: "new1" }));
    open();
    fireEvent.click((await screen.findByText("Copy combo")).closest("button")!);
    await waitFor(() => expect(copy).toHaveBeenCalledWith("c1"));
    expect(await screen.findByText("edit page")).toBeTruthy();
    expect(toast.success).toHaveBeenCalledWith("Copy made");
  });

  it("Delete is hidden for non-admins and ON combos, and shows the store message on 409", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue([combo({ id: "d", name: "Draft one" }), combo({ id: "o", name: "On one", status: "ON" })]);
    const del = vi.spyOn(adminComboApi, "deleteCombo").mockRejectedValue(new ApiError({ code: "COMBO_HAS_ORDERS", message: "It was ordered, switch it off instead." } as never));
    open();
    await screen.findByText("Draft one");
    expect(screen.getAllByText("Delete")).toHaveLength(1);
    fireEvent.click(screen.getByText("Delete").closest("button")!);
    expect(window.confirm).toHaveBeenCalledWith("Delete Draft one? This cannot be undone.");
    await waitFor(() => expect(del).toHaveBeenCalledWith("d"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("It was ordered, switch it off instead."));
    cleanup();
    auth.isAdmin = false;
    open();
    await screen.findByText("Draft one");
    expect(screen.queryByText("Delete")).toBeNull();
  });

  it("shows 20 per page", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue(Array.from({ length: 25 }, (_, i) => combo({ id: `x${i}`, name: `Combo ${String(i).padStart(2, "0")}`, createdAt: `2026-01-${String(i + 1).padStart(2, "0")}` })));
    open();
    await screen.findByText("Page 1 of 2");
    expect(rowsOf()).toHaveLength(20);
    fireEvent.click(screen.getByText("Next"));
    expect(rowsOf()).toHaveLength(5);
  });

  it("empty store offers New combo", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue([]);
    open();
    expect(await screen.findByText(/No combos yet/)).toBeTruthy();
    expect(screen.getAllByText("New combo").length).toBeGreaterThan(0);
  });
});
