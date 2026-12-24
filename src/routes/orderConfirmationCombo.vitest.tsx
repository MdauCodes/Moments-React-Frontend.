import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const ORDER = {
  reference: "MP-TEST",
  total: 6300,
  subtotal: 7000,
  discount: 700,
  comboSaving: 400,
  shippingFee: 0,
  currency: "KES",
  fulfillmentType: "PICKUP",
  items: [
    {
      productName: "Paper cup 8oz",
      quantity: 100,
      unitPrice: 40,
      lineTotal: 4000,
      comboName: "Christmas Cafe Pack",
      orderComboId: "g1",
    },
    { productName: "Kraft bag", quantity: 30, unitPrice: 100, lineTotal: 3000 },
  ],
};

let current: typeof ORDER = ORDER;

vi.mock("@/components/SiteLayout", () => ({
  SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ businessKraPin: "" }) }));
vi.mock("@/services/orderStore", async (orig) => {
  const real = await orig<typeof import("@/services/orderStore")>();
  return {
    ...real,
    orderStore: {
      ...real.orderStore,
      getFullOrder: async () => ({ order: current, source: "cached" }),
      getStatus: async () => ({ order: null, source: "live" }),
    },
  };
});

afterEach(() => { cleanup(); current = ORDER; });

describe("order confirmation", () => {
  it("names the combo and shows its saving", async () => {
    const { default: Page } = await import("./order-confirmation");
    render(
      <MemoryRouter initialEntries={["/order-confirmation?ref=MP-TEST"]}>
        <Page />
      </MemoryRouter>,
    );
    expect(await screen.findByText("Christmas Cafe Pack")).toBeTruthy();
    expect(screen.getByText("Combo saving")).toBeTruthy();
    expect(screen.getByText("Combo saving").nextElementSibling?.textContent).toContain("400");
  });

  // Live, 24 Dec 2026: a paid KES 17 order showed "Total paid KES 0" because the store hides amounts
  // from anyone who has not proved the order is theirs.
  const hidden = { ...ORDER, total: 0, subtotal: 0, discount: 0, comboSaving: 0, items: [] };
  const open = async (state?: unknown) => {
    current = hidden;
    const { default: Page } = await import("./order-confirmation");
    render(
      <MemoryRouter initialEntries={[{ pathname: "/order-confirmation", search: "?ref=MP-TEST", state }]}>
        <Page />
      </MemoryRouter>,
    );
    await screen.findByText("Order reference");
  };

  it("shows the amount checkout took when the store hides the figures", async () => {
    await open({ paidTotal: 17 });
    expect(screen.getByText("Total paid").nextElementSibling?.textContent).toMatch(/17$/);
    expect(screen.queryByText("Goods after savings")).toBeNull();
    expect(screen.queryByText("Download receipt")).toBeNull();
  });

  it("never shows KES 0 when the amount is not known", async () => {
    await open();
    expect(screen.queryByText("Total paid")).toBeNull();
    expect(screen.queryByText("Goods after savings")).toBeNull();
  });
});
