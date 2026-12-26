import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const openEnquiry = vi.fn();
vi.mock("@/contexts/EnquiryContext", () => ({ useEnquiry: () => ({ openEnquiry }) }));
vi.mock("@/components/SiteLayout", () => ({
  SiteLayout: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import GuidePage from "./guide";

const card = (i: number) => ({
  slug: `kraft-${i}`,
  name: `Kraft ${i}`,
  basePrice: 10,
  unit: "piece",
  image: null,
  stockStatus: "IN_STOCK",
});
const data = {
  hubs: [{ slug: "coffee-cups", name: "Coffee cups", count: 18, from: "KES 21 per piece" }],
  eco: [{ key: "", products: [] as ReturnType<typeof card>[] }],
};

beforeEach(() => {
  openEnquiry.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, json: async () => data })),
  );
});
afterEach(() => vi.unstubAllGlobals());

test("each category has a Shop now link and an Enquire button that carries its name", async () => {
  render(
    <MemoryRouter>
      <GuidePage slug="packaging-suppliers-nairobi" />
    </MemoryRouter>,
  );
  const shop = await screen.findByRole("link", { name: "Shop now: Coffee cups" });
  expect(shop.getAttribute("href")).toBe("/shop/coffee-cups/");
  fireEvent.click(screen.getByRole("button", { name: "Enquire: Coffee cups" }));
  expect(openEnquiry).toHaveBeenCalledWith({
    topic: "product",
    message: expect.stringContaining("Coffee cups"),
  });
});

test("a long product group shows eight first and the rest on request", async () => {
  const { ECO_GROUPS } = await import("@/seo/guidePages");
  data.eco = [{ key: ECO_GROUPS[0].key, products: Array.from({ length: 11 }, (_, i) => card(i)) }];
  render(
    <MemoryRouter>
      <GuidePage slug="eco-friendly-packaging-kenya" />
    </MemoryRouter>,
  );
  const more = await screen.findByRole("button", { name: "Show all 11 products" });
  expect(screen.getAllByText(/^Kraft \d+$/)).toHaveLength(8);
  fireEvent.click(more);
  expect(screen.getAllByText(/^Kraft \d+$/)).toHaveLength(11);
});
