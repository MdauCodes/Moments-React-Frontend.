import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ComboBanner } from "./ComboBanner";
import { PRESETS } from "@/lib/comboLook";
import type { ComboCard } from "@/lib/combos";

afterEach(cleanup);

const card: ComboCard = {
  id: "c1", slug: "cafe", name: "Cafe starter", kind: "Café", size: "SMALL", pictureUrl: null, price: 900, startingNormalTotal: 1000,
  percent: 10, saving: 100, wholeSetsInStock: 3, version: 1, inStock: true,
};

const draw = (c: Partial<ComboCard>, extra: Partial<Parameters<typeof ComboBanner>[0]> = {}) =>
  render(<MemoryRouter><ComboBanner card={{ ...card, ...c }} {...extra} /></MemoryRouter>);

describe("ComboBanner draws from the look", () => {
  // First, while no font has been loaded on this page yet.
  it("loads only the fonts the banner needs", () => {
    draw({ bannerLook: { ...PRESETS.NIGHT } });
    const hrefs = [...document.head.querySelectorAll<HTMLLinkElement>("link[data-combo-font]")].map((l) => l.href);
    expect(hrefs.some((h) => h.includes("Bebas+Neue"))).toBe(true);
    expect(hrefs.some((h) => h.includes("Karla"))).toBe(true);
    expect(hrefs.some((h) => h.includes("Poppins"))).toBe(false);
  });
  it("an old combo (bannerStyle only) gets its preset's colours and the default button", () => {
    draw({ bannerStyle: "DARK" });
    const art = screen.getByRole("article");
    expect(art.dataset.bannerStyle).toBe("DARK");
    expect(art.style.background).toContain("linear-gradient");
    expect(screen.getByTestId("banner-button").textContent).toContain("Get this combo");
  });
  it("bannerLook sets fonts, colours, caps, alignment and the button words", () => {
    draw({
      bannerStyle: "BOLD", buttonText: "Order the set",
      bannerLook: { ...PRESETS.CLEAN, align: "center", headlineCaps: true, fonts: { headline: "anton", body: "poppins" }, colors: { ...PRESETS.CLEAN.colors, headline: "#123456" } },
    }, { device: "wide" });
    const h = screen.getByTestId("banner-headline");
    expect(h.style.fontFamily).toContain("Anton");
    expect(h.style.textTransform).toBe("uppercase");
    expect(h.style.color).toBe("rgb(18, 52, 86)");
    expect(screen.getByRole("article").style.background).toBe("rgb(255, 255, 255)");
    expect(screen.getByTestId("banner-button").textContent).toContain("Order the set");
    expect(screen.getByTestId("banner-headline").parentElement?.className).toContain("text-center");
  });
  it("phone look: its own alignment only on phones", () => {
    const look = { ...PRESETS.BOLD, phone: { align: "center" as const } };
    draw({}, { look, device: "phone" });
    expect(screen.getByTestId("banner-headline").parentElement?.className).toContain("text-center");
    cleanup();
    draw({}, { look, device: "wide" });
    expect(screen.getByTestId("banner-headline").parentElement?.className).not.toContain("text-center");
  });
  it("the shade shows only with a picture", () => {
    draw({ pictureUrl: "https://x/p.jpg", bannerLook: { ...PRESETS.BOLD, shade: "strong" } });
    expect(screen.getByTestId("banner-shade")).toBeTruthy();
    cleanup();
    draw({ pictureUrl: null, bannerLook: { ...PRESETS.BOLD, shade: "strong" } });
    expect(screen.queryByTestId("banner-shade")).toBeNull();
  });
});
