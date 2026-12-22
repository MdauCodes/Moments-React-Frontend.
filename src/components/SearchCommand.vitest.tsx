import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

const list = vi.fn();
const searchProducts = vi.fn();
const trackClick = vi.fn(async () => undefined);
const openEnquiry = vi.fn();
vi.mock("@/services/comboApi", () => ({ comboApi: { list: (...a: unknown[]) => list(...a) } }));
vi.mock("@/services/api", () => ({ api: { searchProducts: (...a: unknown[]) => searchProducts(...a), trackClick: (...a: unknown[]) => trackClick(...(a as [])) } }));
vi.mock("@/contexts/EnquiryContext", () => ({ useEnquiry: () => ({ openEnquiry }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { SearchCommand } from "./SearchCommand";

const product = (i: number) => ({ id: `p${i}`, slug: `cup-${i}`, name: `Cup ${i}`, category: "Cups & Lids", moq: 1 });
const combo = (i: number) => ({
  id: `c${i}`, slug: `combo-${i}`, name: `Trade ${i}`, kind: null, size: "SMALL", pictureUrl: null, price: 1000 + i, percent: 3, version: 1, inStock: true,
  itemsPreview: [{ name: "Clear cup", packName: null, quantity: 1, replacementCount: 0, lineTotal: 10 }],
});
const PRODUCTS = Array.from({ length: 8 }, (_, i) => product(i + 1));
const COMBOS = [1, 2, 3].map(combo);

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const onClose = vi.fn();
const show = (q = "cup", open = true) =>
  render(
    <MemoryRouter>
      <SearchCommand open={open} onClose={onClose} initialQuery={q} />
      <Where />
    </MemoryRouter>,
  );
const links = () => Array.from(screen.getByRole("dialog").querySelectorAll('li a')).map((a) => a.getAttribute("href"));
const marked = () => screen.getByRole("dialog").querySelector("[data-highlighted]")?.getAttribute("href");
const key = (k: string, target: Element | Window = window) => fireEvent.keyDown(target, { key: k });
const where = () => screen.getByTestId("where").textContent;
const tab = (name: string) => screen.getByRole("button", { name });

beforeEach(() => {
  list.mockReset(); list.mockResolvedValue(COMBOS);
  searchProducts.mockReset(); searchProducts.mockResolvedValue(PRODUCTS);
  onClose.mockReset();
});
afterEach(cleanup);

describe("search box with combos", () => {
  it("asks for nothing while closed", () => {
    show("cup", false);
    expect(list).not.toHaveBeenCalled();
  });

  it("shows six products, the button, then two combos", async () => {
    show();
    await screen.findByText("Also found in combos");
    await screen.findByText("Cup 1");
    expect(links()).toEqual([1, 2, 3, 4, 5, 6].map((i) => `/products/cup-${i}/`).concat("/combos/combo-1", "/combos/combo-2"));
    expect(screen.getByRole("link", { name: 'See all products for "cup"' }).getAttribute("href")).toBe("/products?q=cup");
    expect(screen.getByRole("dialog", { name: "Search products and combos" }).parentElement).toBe(document.body); // above the bottom menu
    expect(screen.getByPlaceholderText("Search products and combos")).toBeTruthy();
    expect(screen.getAllByText("Combo, has Clear cup")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "See all 3 combos" })).toBeTruthy();
  });

  it("switches views and remembers the choice for the visit", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: "See all 3 combos" }));
    expect(tab("Combos only").getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(screen.getByPlaceholderText("Search products and combos"));
    expect(links()).toEqual(["/combos/combo-1", "/combos/combo-2", "/combos/combo-3"]);
    fireEvent.click(tab("Products only"));
    expect(links()).toHaveLength(8);
    expect(screen.queryByText("Trade 1")).toBeNull();
    cleanup();
    show();
    await screen.findByText("Cup 1");
    expect(tab("Products only").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Trade 1")).toBeNull();
  });

  it("moves through products then combos with the arrows, and Enter opens", async () => {
    show();
    await screen.findByText("Trade 1");
    await screen.findByText("Cup 1");
    expect(marked()).toBe("/products/cup-1/");
    key("ArrowUp");
    expect(marked()).toBe("/combos/combo-2");
    key("ArrowDown");
    for (let i = 0; i < 6; i++) key("ArrowDown");
    expect(marked()).toBe("/combos/combo-1");
    key("Enter");
    expect(where()).toBe("/combos/combo-1");
    expect(onClose).toHaveBeenCalled();
  });

  it("leaves Enter on a button alone", async () => {
    show();
    await screen.findByText("Cup 1");
    key("Enter", tab("Combos only"));
    expect(where()).toBe("/");
  });

  it("starts on the best match when there is one", async () => {
    list.mockResolvedValue([{ ...combo(1), name: "Juice Bar Starter Pack" }]);
    show("juice bar starter");
    await screen.findByText("Best match");
    await screen.findByText("Cup 1");
    expect(marked()).toBe("/combos/combo-1");
  });

  it("does not move a chosen row when the combos arrive late", async () => {
    let give!: (v: unknown) => void;
    list.mockReturnValue(new Promise((r) => { give = r; }));
    show("juice bar starter");
    await screen.findByText("Cup 1"); // products did not wait
    key("ArrowDown");
    await act(async () => give([{ ...combo(1), name: "Juice Bar Starter Pack" }]));
    await screen.findByText("Best match");
    expect(marked()).toBe("/products/cup-2/");
  });

  it("works as before when the combo list fails, even with Combos only remembered", async () => {
    window.sessionStorage.setItem("moments.searchMode.v1", "combos");
    list.mockRejectedValue(new Error("down"));
    show();
    await screen.findByText("Cup 1");
    expect(links()).toHaveLength(6);
    expect(screen.queryByText("Also found in combos")).toBeNull();
    fireEvent.click(tab("All"));
    fireEvent.click(tab("Combos only"));
    expect(tab("Combos only").getAttribute("aria-pressed")).toBe("true");
    await screen.findByText("Combos could not be loaded. Showing products.");
    expect(links()).toHaveLength(6);
  });

  it("says no products match and shows the combos; a failed product search does not keep loading", async () => {
    searchProducts.mockRejectedValue(new Error("down"));
    show();
    await screen.findByText("Trade 1");
    await screen.findByText(/No products match/);
    expect(document.querySelector(".shimmer")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ask us about it/ }));
    expect(openEnquiry).toHaveBeenCalled();
  });

  it("keeps the empty state when nothing matches", async () => {
    searchProducts.mockResolvedValue([]);
    show("pizza");
    await screen.findByRole("link", { name: /Browse all packaging/ });
    expect(screen.queryByText("Trade 1")).toBeNull();
  });

  it("does not let an old slow answer replace a newer one", async () => {
    let old!: (v: unknown) => void;
    searchProducts.mockImplementationOnce(() => new Promise((r) => { old = r; }));
    searchProducts.mockResolvedValue([product(2)]);
    show("cu");
    fireEvent.change(screen.getByPlaceholderText("Search products and combos"), { target: { value: "cup" } });
    await screen.findByText("Cup 2");
    await act(async () => old([product(1)]));
    expect(screen.queryByText("Cup 1")).toBeNull();
  });
});
