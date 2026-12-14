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
      getFullOrder: async () => ({ order: ORDER, source: "cached" }),
      getStatus: async () => ({ order: null, source: "live" }),
    },
  };
});

afterEach(cleanup);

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
});
