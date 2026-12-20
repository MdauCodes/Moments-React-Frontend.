import { describe, expect, it } from "vitest";
import { welcomeOfferAllowedNow } from "./promptEligibility";

const base = { pageViews: 2, addedToCart: false, adSession: false, pathname: "/products" };

describe("welcome offer gating", () => {
  it("never on the first page view", () => {
    expect(welcomeOfferAllowedNow({ ...base, pageViews: 1 })).toBe(false);
    expect(welcomeOfferAllowedNow({ ...base, pageViews: 1, addedToCart: true })).toBe(false);
  });
  it("organic visitor: allowed from the second page", () => {
    expect(welcomeOfferAllowedNow(base)).toBe(true);
  });
  it("ad visitor: only after the first add to cart", () => {
    expect(welcomeOfferAllowedNow({ ...base, adSession: true })).toBe(false);
    expect(welcomeOfferAllowedNow({ ...base, adSession: true, addedToCart: true })).toBe(true);
  });
  it("never on checkout", () => {
    expect(welcomeOfferAllowedNow({ ...base, addedToCart: true, pathname: "/checkout" })).toBe(false);
  });
});
