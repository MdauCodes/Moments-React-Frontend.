import { beforeEach, describe, expect, it } from "vitest";
import { captureMarketingTouch, getCheckoutAttribution, isAdSession, isPaidTouch } from "@/lib/marketingAttribution";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("click ids and ad sessions", () => {
  it("stores gbraid and wbraid in the touch and sends them with the order", () => {
    captureMarketingTouch("?gbraid=GB1&wbraid=WB1", "/", true);
    const a = getCheckoutAttribution();
    expect(a.last?.gbraid).toBe("GB1");
    expect(a.last?.wbraid).toBe("WB1");
    expect(isAdSession()).toBe(true);
  });
  it("recognises paid clicks and not plain campaigns", () => {
    expect(isPaidTouch({ medium: "CPC" })).toBe(true);
    expect(isPaidTouch({ fbclid: "x" })).toBe(true);
    expect(isPaidTouch({ medium: "email" })).toBe(false);
  });
  it("an email campaign is not an ad session", () => {
    captureMarketingTouch("?utm_source=news&utm_medium=email", "/", true);
    expect(isAdSession()).toBe(false);
  });
});
