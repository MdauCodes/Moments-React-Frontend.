import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const addCombo = vi.fn(async () => ({ ok: true }));
const list = vi.fn();
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addCombo }) }));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ whatsappNumber: "254700000000" }) }));
vi.mock("@/contexts/EnquiryContext", () => ({ useEnquiry: () => ({ openEnquiry: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/comboApi", () => ({ comboApi: { list: (...a: unknown[]) => list(...a) } }));

import { HomeCombos } from "./HomeCombos";

const card = (id: string, name: string, kind: string, price: number) => ({
  id, slug: id, name, kind, size: "SMALL", pictureUrl: null, price, startingNormalTotal: price + 50, saving: 50, percent: 5, version: 1, inStock: true,
  itemsPreview: [{ name: `${name} cup`, packName: "Pack of 50", quantity: 2, replacementCount: 0, imageUrl: null }],
});
const CARDS = [card("coffee", "Coffee Shop Small Combo", "Cafes", 451), card("bake", "Bakery starter box", "Bakeries", 571), card("food", "Food starter", "Restaurants", 900)];

function show() {
  return render(<MemoryRouter><HomeCombos /></MemoryRouter>);
}

beforeEach(() => { addCombo.mockClear(); list.mockReset(); list.mockResolvedValue(CARDS); });
afterEach(cleanup);

describe("home combos", () => {
  it("shows the featured combo and the others in a list", async () => {
    show();
    const f = await screen.findByTestId("home-featured");
    expect(f.textContent).toContain("Coffee Shop Small Combo");
    expect(f.textContent).toContain("Save Ksh 50");
    expect(screen.getByText("More combos, tap to see")).toBeTruthy();
    expect(within(screen.getByTestId("home-combo-list")).getAllByRole("button")).toHaveLength(2);
  });

  it("filters by kind chip", async () => {
    show();
    await screen.findByTestId("home-featured");
    expect(screen.getByRole("button", { name: "All · 3" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Bakeries · 1" }));
    expect(screen.getByTestId("home-featured").textContent).toContain("Bakery starter box");
    expect(screen.queryByTestId("home-combo-list")?.querySelectorAll("li").length).toBe(0);
  });

  it("puts a small trade picture in the chips it has one for", async () => {
    list.mockResolvedValue([...CARDS, card("salon", "Salon set", "Salons", 200)]);
    show();
    await screen.findByTestId("home-featured");
    expect(screen.getByRole("button", { name: "Bakeries · 1" }).querySelector("img")?.getAttribute("width")).toBe("28");
    expect(screen.getByRole("button", { name: "Salons · 1" }).querySelector("img")).toBeNull();
  });

  it("search finds by kind and by a synonym", async () => {
    show();
    await screen.findByTestId("home-featured");
    fireEvent.change(screen.getByPlaceholderText(/What kind of business/), { target: { value: "bakery" } });
    expect(screen.getByTestId("home-featured").textContent).toContain("Bakery starter box");
    fireEvent.change(screen.getByPlaceholderText(/What kind of business/), { target: { value: "coffee" } });
    expect(screen.getByTestId("home-featured").textContent).toContain("Coffee Shop Small Combo");
    fireEvent.change(screen.getByPlaceholderText(/What kind of business/), { target: { value: "cafe" } });
    expect(screen.getByTestId("home-featured").textContent).toContain("Coffee Shop Small Combo");
    expect(screen.queryByRole("button", { name: "Bakeries · 1" })).toBeNull();
  });

  it("tapping a row makes it the featured card", async () => {
    show();
    await screen.findByTestId("home-featured");
    fireEvent.click(screen.getByRole("button", { name: "See Bakery starter box" }));
    expect(screen.getByTestId("home-featured").textContent).toContain("Bakery starter box");
    expect(screen.getByTestId("home-showing").textContent).toContain("Back to Coffee Shop Small Combo");
    fireEvent.click(screen.getByRole("button", { name: "Back to Coffee Shop Small Combo" }));
    expect(screen.getByTestId("home-featured").textContent).toContain("Coffee Shop Small Combo");
  });

  it("shows the combo's own picture, not its products, with the two ways on, and adds it to the cart", async () => {
    list.mockResolvedValue([{ ...CARDS[0], pictureUrl: "https://example.test/coffee.jpg", itemsPreview: ["Cup", "Lid", "Sleeve", "Straw", "Bag"].map((name) => ({ name, packName: null, quantity: 1, replacementCount: 0, imageUrl: null })) }, ...CARDS.slice(1)]);
    show();
    const f = await screen.findByTestId("home-featured");
    expect(within(f).getByRole("img", { name: "Coffee Shop Small Combo" }).getAttribute("data-picture")).toBe("own");
    expect(within(f).queryByTestId("home-combo-thumbs")).toBeNull();
    expect(within(f).queryByTestId("combo-names")).toBeNull();
    expect(f.textContent).not.toContain("Straw");
    expect(within(f).getByRole("link", { name: "See what is inside Coffee Shop Small Combo" }).getAttribute("href")).toBe("/combos/coffee");
    expect(within(f).getByTestId("home-whatsapp").textContent).toBe("Ask");
    expect(JSON.parse(within(f).getByTestId("home-whatsapp").getAttribute("data-tap-about")!)).toMatchObject({ source: "COMBO", combos: [{ slug: expect.any(String) }] });
    fireEvent.click(screen.getByRole("button", { name: "Add this combo to cart" }));
    await waitFor(() => expect(addCombo).toHaveBeenCalledWith("coffee"));
  });

  it("shows 5 combos in the list, fades the bottom out and offers Browse more combos", async () => {
    list.mockResolvedValue(Array.from({ length: 9 }, (_, i) => card(`c${i}`, `Combo ${i}`, "Cafes", 100 + i)));
    show();
    await screen.findByTestId("home-featured");
    expect(within(screen.getByTestId("home-combo-list")).getAllByRole("button")).toHaveLength(5);
    expect(screen.getByTestId("home-combo-fade")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Browse more combos" }).getAttribute("href")).toBe("/combos");
    fireEvent.click(screen.getByRole("button", { name: "Cafes · 9" }));
    expect(screen.getByRole("link", { name: "Browse more combos" }).getAttribute("href")).toBe("/combos?kind=Cafes");
  });

  it("has no fade and no Browse more button when the list is short", async () => {
    show();
    await screen.findByTestId("home-featured");
    expect(screen.queryByTestId("home-combo-fade")).toBeNull();
    expect(screen.queryByRole("link", { name: "Browse more combos" })).toBeNull();
  });

  it("says so when nothing matches, and hides when there are no combos", async () => {
    const { unmount } = show();
    await screen.findByTestId("home-featured");
    fireEvent.change(screen.getByPlaceholderText(/What kind of business/), { target: { value: "hardware" } });
    expect(screen.getByTestId("home-combos-none").textContent).toContain("No combo for “hardware” yet.");
    unmount();
    window.sessionStorage.clear(); // a new visit: no list kept from the last page
    list.mockResolvedValue([]);
    show();
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId("home-combos")).toBeNull());
  });
});
