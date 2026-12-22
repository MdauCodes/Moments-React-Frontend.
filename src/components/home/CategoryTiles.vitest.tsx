import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const names = ["Food Packaging", "Drinks Packaging", "Bags and Sacks", "Disposable Tableware", "Cutlery", "Hygiene Essentials", "Dairy", "Pharmacy"];
vi.mock("@/services/api", () => ({ api: { getSegments: async () => names.map((name, i) => ({ id: `s${i}`, name })) } }));

import { CategoryTiles } from "./CategoryTiles";

afterEach(cleanup);

describe("category tiles", () => {
  it("shows six tiles, then all the others on request", async () => {
    render(<MemoryRouter><CategoryTiles /></MemoryRouter>);
    const link = await screen.findByRole("link", { name: /Food Packaging$/ });
    expect(link.getAttribute("href")).toBe("/products?segmentId=s0");
    expect(within(screen.getByTestId("home-category-tiles")).getAllByRole("link")).toHaveLength(6);
    expect(screen.queryByRole("link", { name: /Pharmacy$/ })).toBeNull();
    const photos = [...screen.getByTestId("home-category-tiles").querySelectorAll("img")];
    expect(photos.map((p) => p.getAttribute("loading"))).toEqual(["eager", "eager", "lazy", "lazy", "lazy", "lazy"]);
    expect(photos.every((p) => p.getAttribute("srcset")?.includes("640w") && p.getAttribute("sizes"))).toBe(true);
    const more = screen.getByRole("button", { name: "See all categories" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(more);
    expect(screen.getByRole("link", { name: /Pharmacy$/ }).getAttribute("href")).toBe("/products?segmentId=s7");
    expect(screen.getByRole("button", { name: "Show fewer categories" }).getAttribute("aria-expanded")).toBe("true");
  });
});
