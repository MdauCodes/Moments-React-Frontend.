import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ComboListCard } from "./ComboListCard";
import { defaultMember, filterFamiliesBySize, groupFamilies, sizeLabel, whatsappAskHref } from "@/lib/comboFamilies";
import type { ComboCard, ComboSize } from "@/lib/combos";

const c = (slug: string, name: string, size: ComboSize, price: number, kind: string | null = "Cafes"): ComboCard => ({
  id: slug, slug, name, kind, size, pictureUrl: null, price, startingNormalTotal: price + 500, saving: 500, percent: 10, version: 1, inStock: true,
  itemsPreview: Array.from({ length: size === "SMALL" ? 3 : size === "MEDIUM" ? 5 : 8 }, (_, i) => ({ name: `P${i}`, packName: "Pack", quantity: 1, replacementCount: 0, imageUrl: null })),
});
const CAFE = [c("cafe-chain", "Cafe Mega", "BIG", 9000), c("cafe-start", "Cafe Launch", "SMALL", 3000), c("cafe-grow", "Cafe Boost", "MEDIUM", 5200)];
const XMAS = [c("x1", "Christmas Ka-sherehe", "SMALL", 2000, "Christmas"), c("x2", "Christmas Sherehe Kuu", "MEDIUM", 4000, "Christmas"), c("x3", "Christmas Overflow", "BIG", 8000, "Christmas")];
afterEach(cleanup);

describe("combo families", () => {
  it("groups three sizes into one family, small to big, default middle", () => {
    const fs = groupFamilies([...CAFE, c("solo", "Bakery box", "SMALL", 900, "Bakery")]);
    expect(fs).toHaveLength(2);
    expect(fs[0].members.map((m) => m.slug)).toEqual(["cafe-start", "cafe-grow", "cafe-chain"]);
    expect(defaultMember(fs[0]).slug).toBe("cafe-grow");
    expect(fs[1].members).toHaveLength(1);
  });
  it("keeps combos with no kind or duplicate sizes single", () => {
    expect(groupFamilies([c("a", "Box", "SMALL", 1, null), c("b", "Box", "MEDIUM", 1, null)])).toHaveLength(2);
    expect(groupFamilies([c("a", "Cafe Launch", "SMALL", 1), c("b", "Cafe Boost", "SMALL", 1)])).toHaveLength(2);
  });
  it("uses an explicit familyId when sent", () => {
    const a = { ...c("a", "One", "SMALL", 1), familyId: "f1" }, b = { ...c("b", "Two", "BIG", 1, "Other"), familyId: "f1" };
    expect(groupFamilies([a, b])).toHaveLength(1);
  });
  it("names sizes Starter/Growing/Chain, Christmas keeps its own", () => {
    expect(CAFE.map(sizeLabel).sort()).toEqual(["Chain", "Growing", "Starter"]);
    expect(XMAS.map(sizeLabel)).toEqual(["Ka-sherehe", "Sherehe Kuu", "Overflow"]);
  });
  it("size filter matches by position for business and Christmas families", () => {
    const fs = groupFamilies([...CAFE, ...XMAS]);
    expect(filterFamiliesBySize(fs, "ALL")).toHaveLength(2);
    expect(filterFamiliesBySize(fs, "BIG")).toHaveLength(2);
    expect(filterFamiliesBySize(groupFamilies([...CAFE.filter((m) => m.size !== "BIG"), ...XMAS]), "BIG").map((f) => f.members[0].kind)).toEqual(["Christmas"]);
  });
  it("builds the WhatsApp text", () => {
    const href = whatsappAskHref("254 700 000", CAFE[0]);
    expect(href.startsWith("https://wa.me/254700000?text=")).toBe(true);
    expect(decodeURIComponent(href)).toContain("Hi Moments, I'm interested in the Cafe Mega (Chain) combo: https://momentspackaging.com/combos/cafe-chain");
  });
});

describe("family card", () => {
  const show = () => render(<MemoryRouter><ComboListCard card={CAFE[2]} siblings={[CAFE[1], CAFE[2], CAFE[0]].sort((a, b) => ["SMALL", "MEDIUM", "BIG"].indexOf(a.size) - ["SMALL", "MEDIUM", "BIG"].indexOf(b.size))} /></MemoryRouter>);
  it("switches picture data, price, count, link and tags with the size", () => {
    show();
    const card = screen.getByRole("article");
    expect(card.textContent).toContain("5 products");
    expect(card.querySelector("a[href='/combos/cafe-grow']")).toBeTruthy();
    expect(screen.getByTestId("free-delivery-tag")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Starter" }));
    expect(card.textContent).toContain("3 products");
    expect(card.textContent).toContain("3,000");
    expect(card.querySelector("a[href='/combos/cafe-start']")).toBeTruthy();
    expect(screen.queryByTestId("free-delivery-tag")).toBeNull();
    expect(decodeURIComponent(screen.getByTestId("card-whatsapp").getAttribute("href") ?? "")).toContain("(Starter)");
    expect(screen.getByTestId("card-whatsapp").getAttribute("data-tap-about")).toContain('"source":"COMBO"');
  });
  it("shows no switch for a single combo", () => {
    render(<MemoryRouter><ComboListCard card={CAFE[0]} /></MemoryRouter>);
    expect(screen.queryByTestId("family-size-switch")).toBeNull();
  });
});
