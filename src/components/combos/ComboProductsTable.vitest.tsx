import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("@/services/comboApi", () => ({ comboApi: { swaps: vi.fn() } }));

import { ComboProductsTable, type ProductRow } from "./ComboProductsTable";

const row = (over: Partial<ProductRow> = {}): ProductRow => ({
  key: "a", comboItemId: "s1", productId: "p1", packQuantity: 1, name: "TECH DELI BOX SMALL", packName: null, imageUrl: null,
  unitPrice: 25, quantity: 100, lineTotal: 2500, saving: 125, percent: 5, lowest: 100, moreAllowed: true, ...over,
});

afterEach(cleanup);

describe("products table: amounts within the rules", () => {
  it("a Fixed combo cannot go under its own amount, but can take more", () => {
    const onQuantity = vi.fn();
    render(<ComboProductsTable slug="x" rows={[row()]} onQuantity={onQuantity} onSwap={vi.fn()} />);
    expect((screen.getByLabelText("One fewer TECH DELI BOX SMALL") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("One more TECH DELI BOX SMALL"));
    expect(onQuantity).toHaveBeenCalledWith(0, 101);
  });

  it("one more is greyed when the store says stock would run out", () => {
    render(<ComboProductsTable slug="x" rows={[row({ moreAllowed: false })]} onQuantity={vi.fn()} onSwap={vi.fn()} />);
    expect((screen.getByLabelText("One more TECH DELI BOX SMALL") as HTMLButtonElement).disabled).toBe(true);
  });

  it("a typed amount under the least is brought back up to it", () => {
    const onQuantity = vi.fn();
    render(<ComboProductsTable slug="x" rows={[row({ quantity: 120 })]} onQuantity={onQuantity} onSwap={vi.fn()} />);
    const input = screen.getByLabelText("How many TECH DELI BOX SMALL");
    fireEvent.change(input, { target: { value: "3" } });
    fireEvent.blur(input);
    expect(onQuantity).toHaveBeenCalledWith(0, 100);
  });

  it("shows the line total and the saving in shillings, the unit price per piece", () => {
    render(<ComboProductsTable slug="x" rows={[row()]} onQuantity={vi.fn()} onSwap={vi.fn()} />);
    expect(screen.getByTestId("row-total").textContent).toContain("KSh 2,500");
    expect(screen.getByTestId("row-saving").textContent).toContain("Save KSh 125");
    expect(screen.getAllByText(/KSh 25 each/).length).toBeGreaterThan(0);
  });
});
