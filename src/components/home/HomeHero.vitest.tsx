import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const openEnquiry = vi.fn();
vi.mock("@/contexts/EnquiryContext", () => ({ useEnquiry: () => ({ openEnquiry }) }));

import { HomeHero } from "./HomeHero";

afterEach(cleanup);

describe("home hero", () => {
  it("has the three buttons", () => {
    render(<MemoryRouter><HomeHero /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "All your packaging, one shop in Nairobi" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Shop packaging" }).getAttribute("href")).toBe("/products");
    expect(screen.getByRole("link", { name: "Browse combos" }).getAttribute("href")).toBe("/combos");
    expect(screen.getByTestId("home-hero").querySelector("img")?.getAttribute("srcset")).toContain("640w");
    fireEvent.click(screen.getByRole("button", { name: "Enquire from us" }));
    expect(openEnquiry).toHaveBeenCalledTimes(1);
  });
});
