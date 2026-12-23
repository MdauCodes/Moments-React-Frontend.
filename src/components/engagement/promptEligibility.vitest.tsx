import { describe, expect, it } from "vitest";
import { welcomeOfferAllowedNow } from "./promptEligibility";

const base = { pageViews: 2, addedToCart: false, pathname: "/products" };

describe("welcome offer gating", () => {
  it("never on the first page view", () => {
    expect(welcomeOfferAllowedNow({ ...base, pageViews: 1 })).toBe(false);
    expect(welcomeOfferAllowedNow({ ...base, pageViews: 1, addedToCart: true })).toBe(false);
  });
  it("never before something is in the cart, however many pages were seen", () => {
    expect(welcomeOfferAllowedNow(base)).toBe(false);
    expect(welcomeOfferAllowedNow({ ...base, pageViews: 30 })).toBe(false);
  });
  it("allowed after an add to cart", () => {
    expect(welcomeOfferAllowedNow({ ...base, addedToCart: true })).toBe(true);
  });
  it("never on checkout", () => {
    expect(welcomeOfferAllowedNow({ ...base, addedToCart: true, pathname: "/checkout" })).toBe(false);
  });
});
