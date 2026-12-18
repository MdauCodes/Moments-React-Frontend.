import { it, expect, afterEach, vi } from "vitest";
import { readGuest, rememberCheckout, forgetGuest, riderNumber } from "./guestCheckout";

afterEach(() => { localStorage.clear(); vi.useRealTimers(); });

it("discards old data and expires opted-in details after 30 days", () => {
  vi.useFakeTimers();
  const details = { phone: "payer", tumabodaPhone: "recipient" };
  localStorage.setItem("mpk_guest_checkout_details_v1", JSON.stringify(details));
  expect(readGuest()).toBeNull();
  rememberCheckout(details);
  expect(riderNumber(readGuest<typeof details>()!)).toBe("recipient");
  expect(riderNumber({ phone: "payer" })).toBe("payer");
  vi.advanceTimersByTime(30 * 86400000);
  expect(readGuest()).toBeNull();
  rememberCheckout(details);
  forgetGuest();
  expect(readGuest()).toBeNull();
});
