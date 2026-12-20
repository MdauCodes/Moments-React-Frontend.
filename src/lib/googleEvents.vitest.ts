import { beforeEach, describe, expect, it } from "vitest";
import { CONSENT_KEY } from "@/lib/cookieConsent";
import {
  googleAddComboToCart,
  googleAddToCart,
  googleBeginCheckout,
  googlePurchase,
  googleViewItem,
} from "@/lib/googleEvents";

const layer = () => (window.dataLayer ?? []) as Record<string, unknown>[];
const events = () => layer().filter((e) => typeof e.event === "string");

beforeEach(() => {
  window.dataLayer = [];
  window.localStorage.clear();
});

describe("google ecommerce events", () => {
  it("view_item has the GA4 shape and clears ecommerce first", () => {
    googleViewItem({ id: "p1", name: "Box", price: 120 });
    expect(layer()[0]).toEqual({ ecommerce: null });
    expect(events()[0]).toEqual({
      event: "view_item",
      ecommerce: {
        currency: "KES",
        value: 120,
        items: [{ item_id: "p1", item_name: "Box", price: 120, quantity: 1 }],
      },
    });
  });

  it("add_to_cart for a product: unit price and pieces", () => {
    googleAddToCart({ productId: "p1", name: "Box", units: 10, value: 500 });
    expect(events()[0]).toMatchObject({
      event: "add_to_cart",
      ecommerce: { currency: "KES", value: 500, items: [{ item_id: "p1", price: 50, quantity: 10 }] },
    });
  });

  it("add_to_cart for a combo uses the combo price as value", () => {
    googleAddComboToCart({
      name: "Combo",
      value: 900,
      lines: [
        { productId: "a", name: "A", price: 100, quantity: 5 },
        { productId: "b", name: "B", price: 200, quantity: 2 },
      ],
    });
    const e = events()[0] as { ecommerce: { value: number; items: unknown[] } };
    expect(e.ecommerce.value).toBe(900);
    expect(e.ecommerce.items).toHaveLength(2);
  });

  it("begin_checkout is skipped for an empty cart", () => {
    googleBeginCheckout([], 0);
    expect(layer()).toHaveLength(0);
    googleBeginCheckout([{ productId: "a", name: "A", price: 10, quantity: 3 }], 30);
    expect(events()[0]).toMatchObject({ event: "begin_checkout", ecommerce: { value: 30 } });
  });

  const order = {
    reference: "MP-1",
    value: 1000,
    lines: [{ productId: "a", name: "A", price: 500, quantity: 2 }],
    email: " Jane@Example.com ",
    phone: "0712 345 678",
  };

  it("purchase fires once per reference", () => {
    googlePurchase(order);
    googlePurchase(order);
    const sent = events().filter((e) => e.event === "purchase");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      ecommerce: { transaction_id: "MP-1", value: 1000, currency: "KES" },
    });
    googlePurchase({ ...order, reference: "MP-2" });
    expect(events().filter((e) => e.event === "purchase")).toHaveLength(2);
  });

  it("purchase has no user_data without consent", () => {
    googlePurchase(order);
    expect(events()[0]).not.toHaveProperty("user_data");
    expect(JSON.stringify(layer())).not.toContain("jane@example.com");
  });

  it("purchase carries user_data (lower-case email, E.164 phone) with consent", () => {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice: "accepted" }));
    googlePurchase(order);
    expect(events()[0].user_data).toEqual({ email: "jane@example.com", phone_number: "+254712345678" });
  });

  it("an explicit 'only essentials' choice gives no user_data", () => {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice: "rejected" }));
    googlePurchase(order);
    expect(events()[0]).not.toHaveProperty("user_data");
  });
});
