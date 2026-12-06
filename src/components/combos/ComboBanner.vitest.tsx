import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ComboBanner } from "./ComboBanner";
import { ComboPicture } from "./ComboPicture";
import { layoutForWidth, pictureSpec, type ComboCard, type ComboItemPreview } from "@/lib/combos";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const card: ComboCard = {
  id: "c1", slug: "cafe", name: "Cafe starter", kind: "Café", size: "SMALL", pictureUrl: null, price: 900, startingNormalTotal: 1000,
  percent: 10, saving: 100, wholeSetsInStock: 3, version: 1, inStock: true,
};
const items: ComboItemPreview[] = [
  { name: "Cup", packName: "Pack of 50", quantity: 1, replacementCount: 2, imageUrl: "https://x/cup.jpg" },
  { name: "Lid", packName: null, quantity: 1, replacementCount: 0 },
];
const draw = (c: Partial<ComboCard> = {}) => render(<MemoryRouter><ComboBanner card={{ ...card, ...c }} items={items} /></MemoryRouter>);

describe("ComboBanner", () => {
  it("shows ribbon, headline, saving, products and the box", () => {
    draw({ badgeText: "December combos", headline: "Brew more" });
    expect(screen.getByTestId("banner-badge").textContent).toBe("December combos");
    expect(screen.getByTestId("banner-headline").textContent).toBe("Brew more");
    expect(screen.getByTestId("banner-save").textContent).toContain("Save");
    expect(screen.getAllByTestId("banner-product")).toHaveLength(2);
    expect(screen.getByText("2 other choices")).toBeTruthy();
    expect(screen.getByTestId("banner-add").textContent).toBe("Add the box");
    expect(screen.getByTestId("banner-button").textContent).toContain("See this combo");
  });
  it("falls back to Combo deal and shows an initial tile for a product with no photo", () => {
    draw();
    expect(screen.getByTestId("banner-badge").textContent).toBe("Combo deal");
    expect(screen.getByTestId("photo-initial").textContent).toBe("L");
  });
  it("is a phone layout until its own width says wide", () => {
    let cb: ResizeObserverCallback = () => {};
    vi.stubGlobal("ResizeObserver", class { constructor(f: ResizeObserverCallback) { cb = f; } observe() {} disconnect() {} unobserve() {} });
    draw();
    const art = screen.getByRole("article");
    expect(art.dataset.layout).toBe("phone");
    act(() => cb([{ contentRect: { width: 900 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(art.dataset.layout).toBe("wide");
    act(() => cb([{ contentRect: { width: 400 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(art.dataset.layout).toBe("phone");
  });
  it("a WARM preset banner uses the warm colours, not shop green", () => {
    draw({ bannerStyle: "WARM", bannerLook: { preset: "WARM" } as unknown as ComboCard["bannerLook"] });
    const art = screen.getByRole("article");
    expect(art.dataset.look).toBe("WARM");
    expect(art.style.background).not.toContain("23, 77, 51");
    expect(art.style.background.toLowerCase()).not.toContain("#174d33");
    expect(screen.getByTestId("banner-headline").style.color).toBe("rgb(46, 32, 21)");
    expect(screen.getByTestId("banner-box").style.background).toContain("36, 72, 58");
  });
  it("a custom look applies its own colours", () => {
    draw({ bannerLook: { colors: { bg: "#112233", headline: "#FFFFFF", button: "#FF0000", buttonText: "#FFFFFF" } } as unknown as ComboCard["bannerLook"] });
    expect(screen.getByRole("article").dataset.look).toBe("custom");
    expect(screen.getByTestId("banner-button").style.background).toContain("255, 0, 0");
  });
  it("a combo with no look keeps the green design, and links to what is inside", () => {
    draw();
    expect(screen.getByRole("article").dataset.look).toBe("green");
    expect(screen.getByTestId("banner-inside-link").textContent).toBe("See what's inside");
  });
  it("layoutForWidth switches at 720", () => {
    expect(layoutForWidth(719)).toBe("phone");
    expect(layoutForWidth(720)).toBe("wide");
  });
});

describe("picture rule", () => {
  const it4 = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, imageUrl: i === 1 ? null : `https://x/${i}.jpg` }));
  it("uses the combo's own picture first", () => {
    expect(pictureSpec({ pictureUrl: "https://x/own.jpg" }, it4(3))).toEqual({ kind: "picture", url: "https://x/own.jpg" });
  });
  it("collage layouts by count, first 4 only, initials for missing photos", () => {
    const l = (n: number) => { const s = pictureSpec({ pictureUrl: null }, it4(n)); return s.kind === "collage" ? s : null; };
    expect(l(1)?.layout).toBe("full");
    expect(l(2)?.layout).toBe("pair");
    expect(l(3)?.layout).toBe("grid");
    expect(l(6)?.tiles).toHaveLength(4);
    expect(l(2)?.tiles[1]).toEqual({ url: null, initial: "P" });
    expect(l(0)?.layout).toBe("empty");
  });
  it("renders own picture or collage", () => {
    const { container } = render(<ComboPicture card={{ name: "X", pictureUrl: null }} items={it4(3)} />);
    expect(container.querySelector("[data-picture=collage]")?.getAttribute("data-layout")).toBe("grid");
    cleanup();
    const r = render(<ComboPicture card={{ name: "X", pictureUrl: "https://x/p.jpg" }} items={it4(3)} />);
    expect(r.container.querySelector("[data-picture=own]")).toBeTruthy();
  });
});
