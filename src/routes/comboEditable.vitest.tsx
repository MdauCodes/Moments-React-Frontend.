import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

const cartState = vi.hoisted(() => ({
  value: {
    addCombo: vi.fn(async () => ({ ok: true })),
    replaceComboLines: vi.fn(async () => ({ ok: true })),
    combos: [] as unknown[],
    cartLoading: false,
    storeCartSynced: true as boolean | undefined,
  },
}));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cartState.value, useOptionalCart: () => null }));

// Prices each product, and answers like the store: below 10,000 there is no discount and no buying.
const priceAnswer = vi.hoisted(() => ({
  fn: (lines: Array<{ comboItemId?: string | null; productId: string; packQuantity: number; quantity: number }>) => {
    const unit: Record<string, number> = { p1: 100, p1b: 125, p2: 50, p3: 20 };
    const normal = lines.reduce((n, l) => n + unit[l.productId] * l.quantity, 0);
    const below = normal < 10000;
    return {
      comboVersion: 1,
      // The store's real shape: the lowest value fields and the per line moreAllowed sit beside result, not inside it.
      lowestValue: 10000, belowLowest: below, amountToAdd: below ? 10000 - normal : 0, canBuy: !below,
      lines: lines.map((l) => ({ comboItemId: l.comboItemId ?? null, productId: l.productId, packQuantity: l.packQuantity, moreAllowed: !(l.productId === "p1" && l.quantity >= 60) })),
      result: {
        mode: "FLEXIBLE", normalTotal: normal, startingTotal: 10500, percent: below ? 0 : 10, cappedByLimit: false,
        discount: below ? 0 : normal * 0.1, totalToPay: below ? normal : normal * 0.9, saving: below ? 0 : normal * 0.1,
        sellable: true, unavailableProducts: [],
        lines: lines.map((l) => ({ comboItemId: l.comboItemId ?? null, productId: l.productId, packQuantity: l.packQuantity, quantity: l.quantity, unitPrice: unit[l.productId], lineTotal: unit[l.productId] * l.quantity, share: 0, paidTotal: 0, noDiscountReason: null })),
      },
    };
  },
}));

const CARDS = vi.hoisted(() => [
  { id: "c1", slug: "feast", name: "Feast Combo", kind: "Restaurant", size: "BIG", pictureUrl: null, percent: 10, version: 1, inStock: true, fromValue: 10000 },
  { id: "c2", slug: "bakery", name: "Bakery Moments", kind: "Bakery", size: "SMALL", pictureUrl: null, percent: 10, version: 1, inStock: true, fromValue: 5000, description: "For bakeries and cafes" },
  { id: "c3", slug: "cafe", name: "Cafe Opening", kind: "Cafe", size: "SMALL", pictureUrl: null, percent: 9, version: 1, inStock: true, fromValue: 6500 },
]);

vi.mock("@/services/comboApi", () => ({
  comboApi: {
    detail: vi.fn(async () => ({
      combo: { id: "c1", slug: "feast", name: "Feast Combo", kind: "Restaurant", size: "BIG", pictureUrl: null, price: 9450, startingNormalTotal: 10500, percent: 10, saving: 1050, version: 1, inStock: true, editable: true, lowestValue: 10000, fromValue: 10000 },
      description: null, startsAt: null, endsAt: null, rules: [],
      items: [
        { comboItemId: "i1", productId: "p1", productName: "Containers", imageUrl: null, packQuantity: 1, packName: null, quantity: 60, unitPrice: 100, lineTotal: 6000, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [],
          choices: [
            { productId: "p1", packQuantity: 1, name: "Containers", unitPrice: 100, pictureUrl: null, sellable: true },
            { productId: "p1b", packQuantity: 1, name: "Bagasse containers", unitPrice: 125, pictureUrl: null, sellable: true },
            { productId: "px", packQuantity: 1, name: "Hidden gift box", unitPrice: 10, pictureUrl: null, sellable: false },
          ] },
        { comboItemId: "i2", productId: "p2", productName: "Sauce", imageUrl: null, packQuantity: 1, packName: null, quantity: 90, unitPrice: 50, lineTotal: 4500, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [],
          choices: [{ productId: "p2", packQuantity: 1, name: "Sauce", unitPrice: 50, pictureUrl: null, sellable: true }] },
      ],
    })),
    price: vi.fn(async (_slug: string, lines: never[]) => priceAnswer.fn(lines)),
    list: vi.fn(async () => CARDS),
  },
}));

import ComboDetailPage from "./combos.$slug";
import { comboApi } from "@/services/comboApi";

// These tests render the whole combo page; under a full parallel run they can pass the 5 s default.
vi.setConfig({ testTimeout: 20000 });

function open(path = "/combos/feast") {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /><Route path="/cart" element={<p>cart page</p>} /></Routes></MemoryRouter>);
}
/** The editing controls are closed until asked for. */
const openControls = async () => {
  const b = await screen.findByTestId("change-items");
  if (b.getAttribute("aria-expanded") !== "true") fireEvent.click(b);
};

const lineNamed = (name: string) => screen.getAllByTestId("combo-row").find((li) => within(li).queryByText(name))!;
const ready = async () => { await screen.findByTestId("editable-combo"); await openControls(); await waitFor(() => expect((screen.getByTestId("add-to-cart") as HTMLButtonElement).disabled || screen.getByTestId("value-bar")).toBeTruthy()); };

beforeEach(() => {
  cartState.value.addCombo.mockClear();
  cartState.value.replaceComboLines.mockClear();
  cartState.value.combos = [];
  cartState.value.cartLoading = false;
  cartState.value.storeCartSynced = true;
});
afterEach(cleanup);

describe("editable combo page", () => {
  it("at or above the lowest value: green bar, You save, Add to cart works and sends the lines", async () => {
    open();
    await ready();
    await waitFor(() => expect((screen.getByTestId("add-to-cart") as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByTestId("value-bar").getAttribute("data-state")).toBe("ok");
    expect(screen.getByTestId("value-ok").textContent).toContain("You save KSh 1,050");
    fireEvent.click(screen.getByTestId("add-to-cart"));
    await waitFor(() => expect(cartState.value.addCombo).toHaveBeenCalledTimes(1));
    expect(cartState.value.addCombo).toHaveBeenCalledWith("feast", [
      { comboItemId: "i1", productId: "p1", packQuantity: 1, quantity: 60 },
      { comboItemId: "i2", productId: "p2", packQuantity: 1, quantity: 90 },
    ], { sendLines: true });
  });

  it("below the lowest value: amber bar, the message, Add to cart disabled", async () => {
    open();
    await ready();
    fireEvent.click(within(lineNamed("Sauce")).getByLabelText("Remove Sauce"));
    await waitFor(() => expect(screen.getByTestId("value-bar").getAttribute("data-state")).toBe("below"));
    expect(screen.getByTestId("value-message").textContent).toBe("Add KSh 4,000 more to keep your combo");
    await waitFor(() => expect((screen.getByTestId("add-to-cart") as HTMLButtonElement).disabled).toBe(true));
    expect((screen.getByTestId("add-to-cart-bar") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("edit-summary").textContent).toContain("waits for KSh 10,000");
  });

  it("the plus button is greyed when the store says no more", async () => {
    open();
    await ready();
    await waitFor(() => expect((screen.getByLabelText("One more Containers") as HTMLButtonElement).disabled).toBe(true));
    expect((screen.getByLabelText("One more Sauce") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(within(lineNamed("Sauce")).getByLabelText("One more Sauce"));
    expect((within(lineNamed("Sauce")).getByTestId("qty") as HTMLInputElement).value).toBe("91");
  });

  it("remove shows Undo, and Undo puts the line back where it was", async () => {
    open();
    await ready();
    fireEvent.click(within(lineNamed("Containers")).getByLabelText("Remove Containers"));
    expect(screen.getByTestId("removed-note").textContent).toContain("Containers removed.");
    expect(screen.getAllByTestId("combo-row")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    const rows = screen.getAllByTestId("combo-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("Containers");
    expect(screen.queryByTestId("removed-note")).toBeNull();
  });

  it("quick add chips: removed product first, quantity is the packs needed, adding one closes the gap", async () => {
    open();
    await ready();
    fireEvent.click(within(lineNamed("Sauce")).getByLabelText("Remove Sauce"));
    const bar = await screen.findByTestId("quick-add");
    const chips = within(bar).getAllByRole("button");
    expect(chips.map((c) => c.textContent)).toEqual(["+ Sauce x80, KSh 4,000", "+ Bagasse containers x32, KSh 4,000"]);
    fireEvent.click(chips[0]);
    await waitFor(() => expect(screen.getByTestId("value-bar").getAttribute("data-state")).toBe("ok"));
    expect(screen.queryByTestId("quick-add")).toBeNull();
    expect((within(lineNamed("Sauce")).getByTestId("qty") as HTMLInputElement).value).toBe("80");
  });

  it("Add a product lists only choices of this combo, not products already in it or ones that cannot be sold", async () => {
    open();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "+ Add a product" }));
    const dialog = screen.getByRole("dialog");
    const names = within(dialog).getAllByTestId("sheet-choice").map((li) => li.textContent);
    expect(names).toHaveLength(1);
    expect(names[0]).toContain("Bagasse containers");
    expect(dialog.textContent).toContain("Replacements you can use");
    expect(dialog.textContent).not.toContain("Hidden gift box");
    fireEvent.click(within(dialog).getByRole("button", { name: "Add Bagasse containers" }));
    expect(within(dialog).queryAllByTestId("sheet-choice")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Done, back to my combo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getAllByTestId("combo-row")).toHaveLength(3);
  });

  it("?cart= opens the cart's own lines and the button saves them with replace", async () => {
    cartState.value.combos = [{
      id: "g1", slug: "feast", lines: [
        { id: "l1", productId: "p1", productName: "Containers", primaryImageUrl: "", quantity: 70, unitPrice: 100, lineTotal: 7000, comboItemId: "i1", packQuantity: 1 },
        { id: "l2", productId: "p2", productName: "Sauce", primaryImageUrl: "", quantity: 90, unitPrice: 50, lineTotal: 4500, comboItemId: "i2", packQuantity: 1 },
      ],
    }];
    open("/combos/feast?cart=g1");
    await ready();
    expect((within(lineNamed("Containers")).getByTestId("qty") as HTMLInputElement).value).toBe("70");
    await waitFor(() => expect((screen.getByTestId("add-to-cart") as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByTestId("add-to-cart").textContent).toContain("Save changes");
    expect(screen.getByTestId("add-to-cart-bar").textContent).toContain("Save changes");
    fireEvent.click(screen.getByTestId("add-to-cart"));
    await waitFor(() => expect(cartState.value.replaceComboLines).toHaveBeenCalledTimes(1));
    expect(cartState.value.replaceComboLines).toHaveBeenCalledWith("g1", [
      { comboItemId: "i1", productId: "p1", packQuantity: 1, quantity: 70 },
      { comboItemId: "i2", productId: "p2", packQuantity: 1, quantity: 90 },
    ]);
    expect(cartState.value.addCombo).not.toHaveBeenCalled();
    await screen.findByText("cart page");
  });
});

describe("?cart= on a reload", () => {
  const group = () => ({
    id: "g1", slug: "feast", lines: [
      { id: "l1", productId: "p1", productName: "Containers", primaryImageUrl: "", quantity: 70, unitPrice: 100, lineTotal: 7000, comboItemId: "i1", packQuantity: 1 },
      { id: "l2", productId: "p2", productName: "Sauce", primaryImageUrl: "", quantity: 90, unitPrice: 50, lineTotal: 4500, comboItemId: "i2", packQuantity: 1 },
    ],
  });
  const page = () => <MemoryRouter initialEntries={["/combos/feast?cart=g1"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /></Routes></MemoryRouter>;

  it("waits for the store's cart (local copy loaded, combos not yet), then fills from the cart's lines, never the starting ones", async () => {
    cartState.value.cartLoading = false; // cleared after localStorage
    cartState.value.storeCartSynced = false; // the store has not answered yet
    const { rerender } = render(page());
    await screen.findByText("Loading your combo…");
    expect(screen.queryByTestId("edit-lines")).toBeNull();
    expect(screen.queryByTestId("add-to-cart")).toBeNull();
    cartState.value.combos = [group()];
    cartState.value.storeCartSynced = true;
    rerender(page());
    await waitFor(() => expect((within(lineNamed("Containers")).getByTestId("qty") as HTMLInputElement).value).toBe("70"));
    expect(screen.getByTestId("add-to-cart").textContent).toContain("Save changes");
  });

  it("says so in plain words when that combo is not in the cart (or is a different combo)", async () => {
    cartState.value.combos = [{ ...group(), slug: "other" }];
    open("/combos/feast?cart=g1");
    expect((await screen.findByTestId("cart-group-missing")).textContent).toContain("That combo is not in your cart any more.");
    expect(screen.queryByTestId("edit-lines")).toBeNull();
  });
});

describe("share and more combos", () => {
  it("the share sheet has a WhatsApp link with the combo address, and Copy link says Link copied", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    open();
    await ready();
    fireEvent.click(screen.getByTestId("share-button"));
    const dialog = screen.getByRole("dialog", { name: "Share this combo" });
    const url = `${window.location.origin}/combos/feast`;
    expect((within(dialog).getByLabelText("Link to this combo") as HTMLInputElement).value).toBe(url);
    const wa = within(dialog).getByRole("link", { name: "Share on WhatsApp" });
    expect(wa.getAttribute("href")).toBe(`https://wa.me/?text=${encodeURIComponent(`Feast Combo ${url}`)}`);
    fireEvent.click(within(dialog).getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Link copied" })).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith(url);
  });

  it("Combos like this one leaves out this combo and links to all combos", async () => {
    open();
    const row = await screen.findByTestId("related-combos-row");
    await waitFor(() => expect(within(row).getAllByTestId("related-combo")).toHaveLength(2));
    const names = within(row).getAllByTestId("related-combo").map((c) => c.textContent ?? "");
    expect(names.join("|")).not.toContain("Feast Combo");
    expect(names.join("|")).toContain("Bakery Moments");
    expect(names.join("|")).toContain("Cafe Opening");
    expect(comboApi.list).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "See all combos" }).getAttribute("href")).toBe("/combos");
    expect(screen.queryByTestId("more-combos")).toBeNull();
  });
});

describe("price problems and the Add to cart button", () => {
  it("shows the store's own words when it refuses an amount, with no pointless Try again", async () => {
    const price = comboApi.price as unknown as ReturnType<typeof vi.fn>;
    price.mockRejectedValue(Object.assign(new Error("There is not enough of Containers left."), { status: 400 }));
    open();
    expect((await screen.findByTestId("edit-message", {}, { timeout: 8000 })).textContent).toBe("There is not enough of Containers left.");
    expect(screen.queryByTestId("price-retry")).toBeNull();
    price.mockImplementation(async (_slug: string, lines: never[]) => priceAnswer.fn(lines));
  });

  it("shows no money when pricing fails, says so, and Try again prices the same lines", async () => {
    const price = comboApi.price as unknown as ReturnType<typeof vi.fn>;
    price.mockRejectedValue(new Error("Request failed (500)"));
    open();
    expect((await screen.findByTestId("edit-message", {}, { timeout: 8000 })).textContent).toBe("We could not work out the price. Please try again.");
    await openControls();
    expect(screen.queryByTestId("price-now")).toBeNull();
    expect(screen.queryByTestId("edit-total")).toBeNull();
    expect(screen.queryByTestId("value-panel")).toBeNull();
    expect(screen.queryByTestId("add-to-cart-bar")?.textContent ?? "").not.toMatch(/KSh/);
    expect((screen.getByTestId("add-to-cart") as HTMLButtonElement).disabled).toBe(true);
    price.mockImplementation(async (_slug: string, lines: never[]) => priceAnswer.fn(lines));
    fireEvent.click(screen.getByTestId("price-retry"));
    await waitFor(() => expect(screen.getByTestId("edit-total")).toBeTruthy());
    expect(screen.queryByTestId("edit-message")).toBeNull();
  });

  it("goes back to Add to cart after the amounts change once the combo was added", async () => {
    open();
    await ready();
    await waitFor(() => expect((screen.getByTestId("add-to-cart") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("add-to-cart"));
    await waitFor(() => expect(screen.getAllByText("View cart").length).toBeGreaterThan(0));
    fireEvent.click(within(lineNamed("Sauce")).getByLabelText("One more Sauce"));
    await waitFor(() => expect(screen.queryAllByText("View cart")).toHaveLength(0));
  });
});
