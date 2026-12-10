import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ComboListCard } from "./ComboListCard";
import { ComboFab, FabMain } from "./ComboFab";
import { BannerLivePreview, DESKTOP_SCROLLBAR_PX, pageBox } from "@/components/admin/combos/BannerLivePreview";
import type { ComboCard, ComboItemPreview } from "@/lib/combos";
import { resolveLook } from "@/lib/comboLook";

vi.mock("@/components/admin/combos/ComboDraftPreview", () => ({
  useDraftPrice: () => ({ result: null, note: null }),
  useProductImages: () => ({}),
}));

afterEach(() => cleanup());

const items: ComboItemPreview[] = [
  { name: "Cup", packName: null, quantity: 1, replacementCount: 0, imageUrl: "https://x/cup.jpg" },
  { name: "Lid", packName: null, quantity: 1, replacementCount: 0 },
];
const card: ComboCard = {
  id: "c1", slug: "cafe", name: "Cafe starter", kind: "Cafe", size: "SMALL", pictureUrl: null, price: 900, startingNormalTotal: 1000,
  percent: 10, saving: 100, version: 1, inStock: true, itemsPreview: items,
};

describe("combo card on the Combos page", () => {
  it("keeps the price and button at the bottom and the picture inside its 4:3 box", () => {
    render(<MemoryRouter><ComboListCard card={card} /></MemoryRouter>);
    expect(screen.getByTestId("combo-card-price").className).toContain("mt-auto");
    const box = screen.getByRole("img", { name: "Cafe starter" }).closest(".aspect-\\[4\\/3\\]");
    expect(box?.className).toContain("overflow-hidden");
  });
});

describe("staff live preview", () => {
  it("uses the shop's own page widths", () => {
    expect(pageBox("phone", "list")).toMatchObject({ width: 390, pad: 20, cols: 1 });
    expect(pageBox("tablet", "list")).toMatchObject({ width: 768, pad: 20, cols: 2 });
    expect(pageBox("desktop", "list")).toMatchObject({ width: 1280 - DESKTOP_SCROLLBAR_PX, pad: 32, cols: 3 });
    expect(pageBox("desktop", "page").width).toBe(1152);
  });

  it("draws the real Combos page card, then the Deals banner and the combo page top", () => {
    const { itemsPreview: _drop, ...bare } = card;
    render(<MemoryRouter><BannerLivePreview card={bare as ComboCard} items={items} look={resolveLook(card)} /></MemoryRouter>);
    expect(screen.getByTestId("preview-list").querySelector("article[aria-label='Cafe starter']")).toBeTruthy();
    expect(screen.getByTestId("preview-list").textContent).toContain("2 products");
    fireEvent.click(screen.getByRole("button", { name: "Tablet" }));
    expect(screen.getAllByTestId("preview-other-card")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Deals page" }));
    expect(screen.getByTestId("preview-deals").querySelector("[data-testid=banner-button]")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Combo page" }));
    expect(screen.getByTestId("preview-page").querySelector("h1")).toBeTruthy();
  });
});

describe("floating buttons", () => {
  it("step aside when told, and show the price on the main button", () => {
    const { rerender } = render(<ComboFab hide={false}><FabMain icon={null} onClick={() => {}} price="Ksh 900">Add to cart</FabMain></ComboFab>);
    expect(screen.getByTestId("fab-price").textContent).toBe("Ksh 900");
    expect(screen.getByTestId("combo-fab").className).not.toContain("opacity-0");
    rerender(<ComboFab hide><FabMain icon={null} onClick={() => {}}>Add to cart</FabMain></ComboFab>);
    expect(screen.getByTestId("combo-fab").className).toContain("opacity-0");
    expect(screen.getByTestId("combo-fab").getAttribute("aria-hidden")).toBe("true");
  });
});
