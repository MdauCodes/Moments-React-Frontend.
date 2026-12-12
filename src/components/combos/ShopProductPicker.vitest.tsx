import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ShopProductPicker } from "@/components/combos/ShopProductPicker";

vi.mock("@/services/api", () => ({
  api: {
    getCategories: vi.fn(async () => [{ id: "c1", segmentId: "s", name: "Boxes" }]),
    getDiversifiedProducts: vi.fn(async () => [
      { id: "p1", slug: "deli", name: "Pan Kraft Deli Box", basePrice: 25, image: "" },
    ]),
    getProducts: vi.fn(async () => [
      { id: "p2", slug: "cup", name: "Cup", basePrice: 10, image: "" },
    ]),
    searchProducts: vi.fn(async () => [
      { id: "p3", slug: "tech", name: "Tech Deli Box", basePrice: 24, image: "" },
    ]),
  },
}));

describe("ShopProductPicker (any shop product in a combo)", () => {
  it("lists products, filters by category, searches, and adds", async () => {
    const onAdd = vi.fn();
    render(<ShopProductPicker onAdd={onAdd} inCombo={new Set()} />);
    expect(await screen.findByText("Pan Kraft Deli Box")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Boxes" }));
    expect(await screen.findByText("Cup")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Search products"), { target: { value: "deli" } });
    await waitFor(() => expect(screen.getByText("Tech Deli Box")).toBeTruthy(), { timeout: 2000 });
    fireEvent.click(screen.getByRole("button", { name: "Add Tech Deli Box" }));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ id: "p3" }));
  });
});
