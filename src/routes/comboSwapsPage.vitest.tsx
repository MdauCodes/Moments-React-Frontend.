import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/layouts/AdminLayout", () => ({ AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));
vi.mock("@/components/admin/combos/ProductPicker", () => ({ ProductPicker: ({ label }: { label: string }) => <div data-testid="picker">{label}</div> }));
vi.mock("@/services/adminComboApi", () => ({
  adminComboApi: { swapsAll: vi.fn(), swapAdd: vi.fn(), swapDismiss: vi.fn(), swapRemove: vi.fn(), swapConfirmAll: vi.fn() },
}));

import AdminComboSwapsPage from "./_adminAuth.admin.combos.swaps";
import { adminComboApi, type ComboSwaps, type SwapOption } from "@/services/adminComboApi";

const opt = (over: Partial<SwapOption>): SwapOption => ({
  replacementId: null, productId: "p2", productName: "Pan bag", brand: "Pan", imageUrl: null, packQuantity: 1, packName: null,
  unitPrice: 100, quantity: 2, difference: 150, source: "SUGGESTED", available: true, ...over,
});
function combo(over: Partial<ComboSwaps> = {}, room = 3): ComboSwaps {
  return {
    comboId: "c1", name: "Cafe pack", slug: "cafe", mode: "FIXED", status: "ON", version: 1, confirmed: 1, suggested: 1, brands: ["Tech", "Pan"],
    slots: [{
      comboItemId: "s1", productId: "p1", productName: "Tech bag", brand: "Tech", imageUrl: null, packQuantity: 1, packName: null, quantity: 2, unitPrice: 90,
      swaps: [opt({ replacementId: "r1", productId: "p3", productName: "Dune bag", source: "STAFF", difference: -150 })],
      suggested: [opt({})], room,
    }],
    ...over,
  };
}
const api = adminComboApi as unknown as Record<string, ReturnType<typeof vi.fn>>;

async function open(c = combo()) {
  api.swapsAll.mockResolvedValue([c]);
  render(<MemoryRouter><AdminComboSwapsPage /></MemoryRouter>);
  await screen.findByText("Cafe pack");
  fireEvent.click(screen.getByRole("button", { name: /Cafe pack/ }));
}

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); });
afterEach(cleanup);

describe("Swaps page", () => {
  it("lists combos with counts and brands", async () => {
    api.swapsAll.mockResolvedValue([combo()]);
    render(<MemoryRouter><AdminComboSwapsPage /></MemoryRouter>);
    expect(await screen.findByText("Cafe pack")).toBeTruthy();
    expect(screen.getByText("1 swaps on · 1 to check")).toBeTruthy();
    expect(screen.getByText("Tech ↔ Pan")).toBeTruthy();
  });
  it("Confirm calls the add endpoint", async () => {
    api.swapAdd.mockResolvedValue(combo({ suggested: 0 }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Confirm Pan bag" }));
    await waitFor(() => expect(api.swapAdd).toHaveBeenCalledWith("c1", "s1", { productId: "p2", packQuantity: 1 }));
  });
  it("Not a match calls dismiss", async () => {
    api.swapDismiss.mockResolvedValue(combo({ suggested: 0 }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Not a match Pan bag" }));
    await waitFor(() => expect(api.swapDismiss).toHaveBeenCalledWith("c1", "s1", { productId: "p2", packQuantity: 1 }));
  });
  it("Remove calls delete", async () => {
    api.swapRemove.mockResolvedValue(combo({ confirmed: 0 }));
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Remove Dune bag" }));
    await waitFor(() => expect(api.swapRemove).toHaveBeenCalledWith("c1", "s1", "r1"));
  });
  it("Full hides Add and Confirm", async () => {
    await open(combo({}, 0));
    expect(screen.getByTestId("swaps-full").textContent).toBe("Full: 1 swaps");
    expect(screen.queryByTestId("picker")).toBeNull();
    expect(screen.queryByRole("button", { name: "Confirm Pan bag" })).toBeNull();
  });
});
