import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() }) }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const cart = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cart.value, useOptionalCart: () => null }));
const api = vi.hoisted(() => ({ detail: vi.fn(), price: vi.fn(), list: vi.fn(), swaps: vi.fn() }));
vi.mock("@/services/comboApi", () => ({ comboApi: api, ComboApiError: class extends Error {} }));

import ComboDetailPage from "./combos.$slug";
import { endsText } from "@/lib/combos";

vi.setConfig({ testTimeout: 20000 });

const item = (id: string, over: Record<string, unknown> = {}) => ({
  comboItemId: id, productId: `p-${id}`, productName: `Item ${id}`, imageUrl: null, packQuantity: 1, packName: null, quantity: 2,
  unitPrice: 1000, lineTotal: 2000, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [], ...over,
});
const card = (over: Record<string, unknown> = {}) => ({
  id: "c1", slug: "juice", name: "Juice Starter Pack", kind: "Juice bar", size: "SMALL", pictureUrl: null, price: 3600,
  startingNormalTotal: 4000, percent: 10, saving: 400, version: 1, inStock: true, ...over,
});
/** 1,000 a piece, 10% off; under `lowest` there is no discount and no buying. */
function setup({ editable = false, lowest = 0, first = {} as Record<string, unknown>, out = [] as string[], over = {} as Record<string, unknown>, noOffer = null as string | null } = {}) {
  const c = card({ ...(editable ? { editable: true, lowestValue: lowest } : {}), ...over });
  api.detail.mockResolvedValue({ combo: c, description: "For a juice bar.", startsAt: null, endsAt: null, rules: [], items: [item("a", first), item("b")] });
  api.price.mockImplementation(async (_s: string, lines: Array<{ productId: string; packQuantity: number; quantity: number }>) => {
    const normal = lines.reduce((n, l) => n + l.quantity * 1000, 0);
    const below = normal < lowest;
    const total = below ? normal : normal * 0.9;
    return {
      comboVersion: 1, belowLowest: below, amountToAdd: below ? lowest - normal : 0, canBuy: !below,
      result: { normalTotal: normal, percent: below ? 0 : 10, discount: normal - total, saving: normal - total, totalToPay: total, sellable: out.length === 0, unavailableProducts: out,
        lines: lines.map((l) => ({ ...l, lineTotal: l.quantity * 1000, share: 0, noDiscountReason: l.productId === "p-a" ? noOffer : null })) },
    };
  });
}
const open = (path = "/combos/juice") => render(
  <MemoryRouter initialEntries={[path]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>,
);
const toggle = () => screen.findByTestId("change-items");
const expanded = async () => (await toggle()).getAttribute("aria-expanded");

beforeEach(() => {
  cart.value = { addCombo: vi.fn(async () => ({ ok: true })), replaceComboLines: vi.fn(), combos: [], cartLoading: false, storeCartSynced: true };
  api.list.mockResolvedValue([card(), card({ id: "c2", slug: "juice-growing", name: "Juice Growing Pack", size: "MEDIUM", price: 6731 })]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

for (const editable of [false, true]) {
  describe(`combo page, ${editable ? "changeable" : "set"} combo`, () => {
    it("keeps the controls closed until asked for", async () => {
      setup({ editable });
      open();
      expect(await expanded()).toBe("false");
      expect(screen.queryByTestId("combo-products")).toBeNull();
      fireEvent.click(await toggle());
      expect(await expanded()).toBe("true");
      expect(screen.getByTestId("combo-products")).toBeTruthy();
    });

    it("opens by itself when a product is out of stock, and warns in the list once closed", async () => {
      setup({ editable, first: { inStock: false, needsSwap: true }, out: ["p-a"] });
      open();
      await waitFor(async () => expect(await expanded()).toBe("true"));
      fireEvent.click(await toggle());
      expect(await expanded()).toBe("false");
      expect(screen.getByTestId("inside-note").textContent).toContain("Out of stock");
    });

    it("price, old price, percent, badge and delivery line follow an edit", async () => {
      setup({ editable });
      open();
      await screen.findByTestId("price-now");
      expect(screen.getByTestId("price-now").textContent).toBe("KSh 3,600");
      expect(screen.getByTestId("price-old").textContent).toBe("KSh 4,000");
      expect(screen.getByTestId("price-off").textContent).toBe("10% off");
      expect(screen.getByTestId("save-badge").textContent).toBe("Save KSh 400");
      expect(screen.getByTestId("delivery-gap").textContent).toBe("Add KSh 1,400 more for free CBD delivery");
      fireEvent.click(await toggle());
      fireEvent.click(screen.getByLabelText("One more Item a"));
      fireEvent.click(screen.getByLabelText("One more Item a"));
      await waitFor(() => expect(screen.getByTestId("price-now").textContent).toBe("KSh 5,400"), { timeout: 5000 });
      expect(screen.getByTestId("price-old").textContent).toBe("KSh 6,000");
      expect(screen.getByTestId("save-badge").textContent).toBe("Save KSh 600");
      expect(screen.getByTestId("free-delivery").textContent).toBe("Free delivery in Nairobi CBD");
      expect(screen.queryByTestId("delivery-gap")).toBeNull();
      expect(screen.getByTestId("add-to-cart-bar").textContent).toBe("Add to cart, KSh 5,400");
    });

    it("the bar becomes View cart after adding", async () => {
      setup({ editable });
      open();
      const bar = await screen.findByTestId("add-to-cart-bar");
      // wait for the first price answer: the button is greyed while it is on its way
      await waitFor(() => expect(api.price).toHaveBeenCalled(), { timeout: 5000 });
      await waitFor(() => expect((bar as HTMLButtonElement).disabled).toBe(false), { timeout: 5000 });
      fireEvent.click(bar);
      expect((await screen.findByTestId("bar-view-cart")).textContent).toBe("View cart");
      expect(screen.queryByTestId("add-to-cart-bar")).toBeNull();
      expect(screen.getByTestId("view-cart").textContent).toBe("View cart");
      // a second identical combo can be added, from the bar or the price card
      const add = cart.value.addCombo as ReturnType<typeof vi.fn>;
      fireEvent.click(screen.getByTestId("add-to-cart-bar-again"));
      await waitFor(() => expect(add).toHaveBeenCalledTimes(2));
      await waitFor(() => expect((screen.getByTestId("add-to-cart-again") as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(screen.getByTestId("add-to-cart-again"));
      await waitFor(() => expect(add).toHaveBeenCalledTimes(3));
    });

    it("shows when the offer ends, only when it has an end date", async () => {
      setup({ editable, over: { endsAt: "2099-01-05T12:00:00Z" } });
      open();
      expect((await screen.findByTestId("offer-ends")).textContent).toBe(endsText("2099-01-05T12:00:00Z"));
      cleanup();
      setup({ editable });
      open();
      await screen.findByTestId("price-now");
      expect(screen.queryByTestId("offer-ends")).toBeNull();
    });

    it("says in the compact list when a product gets no combo discount", async () => {
      setup({ editable, noOffer: "NEVER_DISCOUNTED" });
      open();
      await waitFor(() => expect(screen.getByTestId("inside-note").textContent).toContain("No combo discount"), { timeout: 5000 });
    });
  });
}

describe("controls that open by themselves", () => {
  it("opens when the value is under the lowest", async () => {
    setup({ editable: true, lowest: 9000 });
    open();
    await waitFor(async () => expect(await expanded()).toBe("true"));
    expect(screen.getByTestId("value-bar").getAttribute("data-state")).toBe("below");
    expect(screen.queryByTestId("save-badge")).toBeNull();
  });

  it("opens when editing a combo already in the cart", async () => {
    setup({ editable: true });
    cart.value.combos = [{ id: "g1", slug: "juice", lines: [
      { productId: "p-a", productName: "Item a", quantity: 3, unitPrice: 1000, comboItemId: "a", packQuantity: 1 },
      { productId: "p-b", productName: "Item b", quantity: 2, unitPrice: 1000, comboItemId: "b", packQuantity: 1 },
    ] }];
    open("/combos/juice?cart=g1");
    await waitFor(async () => expect(await expanded()).toBe("true"));
    await waitFor(() => expect(screen.getByTestId("add-to-cart-bar").textContent).toBe("Save changes, KSh 4,500"), { timeout: 5000 });
  });
});

describe("stock warnings", () => {
  it("drop once the store's price answer says the product is fine", async () => {
    setup({ editable: true, first: { inStock: false, needsSwap: true } });
    open();
    await waitFor(async () => expect(await expanded()).toBe("true"));
    await waitFor(() => expect((screen.getByTestId("add-to-cart") as HTMLButtonElement).disabled).toBe(false), { timeout: 5000 });
    fireEvent.click(await toggle());
    expect(screen.queryByTestId("inside-note")).toBeNull();
  });
});

describe("a changeable combo with no card price", () => {
  it("shows no price until the first quote, never KSh 0", async () => {
    setup({ editable: true, over: { price: null, startingNormalTotal: null } });
    open();
    await screen.findByTestId("add-to-cart-bar");
    expect(screen.queryByTestId("price-now")).toBeNull();
    expect(screen.getByTestId("add-to-cart-bar").textContent).toBe("Add to cart");
    expect(screen.getByTestId("editable-combo").textContent).not.toContain("KSh 0");
    expect((await screen.findByTestId("price-now", {}, { timeout: 5000 })).textContent).toBe("KSh 3,600");
  });
});

describe("other sizes", () => {
  it("links to the other sizes with their prices", async () => {
    setup();
    open();
    const sizes = await screen.findByTestId("other-sizes");
    expect(sizes.textContent).toContain("Growing");
    expect(sizes.textContent).toContain("KSh 6,731");
    expect(within(sizes).getByRole("link", { name: /Growing/ }).getAttribute("href")).toBe("/combos/juice-growing");
  });
});
