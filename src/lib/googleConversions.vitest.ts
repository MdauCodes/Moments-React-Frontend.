import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/api", () => ({ apiFetch: vi.fn(() => Promise.resolve({})) }));
const metaContact = vi.fn();
vi.mock("@/lib/metaEvents", () => ({ metaContact: (c: string) => metaContact(c) }));

import { CONVERSION_LABELS, contactKind, googleConversion, installContactClicks } from "./googleConversions";
import { googleAddToCart, googleBeginCheckout, googlePurchase } from "./googleEvents";
import { apiFetch } from "@/config/api";
import { GOOGLE_DIRECTIONS_URL } from "./businessLinks";
import { trackedWhatsAppHref } from "./whatsappRef";

type Conversion = { send_to: string; value: number; currency: string; transaction_id?: string };
/** gtag() pushes its arguments object, so a conversion is ["event", "conversion", {...}]. */
const sent = () =>
  ((window.dataLayer ?? []) as ArrayLike<unknown>[])
    .filter((e) => e[0] === "event" && e[1] === "conversion")
    .map((e) => e[2] as Conversion);
const to = (k: keyof typeof CONVERSION_LABELS) => `AW-18572817278/${CONVERSION_LABELS[k]}`;

function tap(href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.innerHTML = "<span>go</span>";
  a.addEventListener("click", (e) => e.preventDefault());
  document.body.appendChild(a);
  (a.firstChild as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}

let remove: () => void;
beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem("mpk_google_tag_debug", "1");
  window.history.pushState({}, "", "/");
  googleConversion("email"); // starts the tag once
  window.dataLayer!.length = 0;
  metaContact.mockClear();
  remove = installContactClicks();
});
afterEach(() => {
  remove();
  document.body.innerHTML = "";
});

describe("Google Ads conversions", () => {
  it("has eight different labels", () => {
    expect(new Set(Object.values(CONVERSION_LABELS)).size).toBe(8);
  });

  it("sends a purchase once, with the goods value and the order reference", () => {
    const order = { reference: "MP-9", value: 1250.5, lines: [{ productId: "a", name: "A", price: 1, quantity: 1 }], email: "a@b.co", phone: "0712345678" };
    googlePurchase(order);
    googlePurchase(order);
    expect(sent()).toEqual([{ send_to: to("purchase"), value: 1250.5, currency: "KES", transaction_id: "MP-9" }]);
  });

  it("sends carts and checkouts with their value, and nothing for an empty checkout", () => {
    googleBeginCheckout([], 0);
    googleAddToCart({ productId: "a", name: "A", units: 2, value: 300 });
    googleBeginCheckout([{ productId: "a", name: "A", price: 150, quantity: 2 }], 300);
    expect(sent().map((c) => [c.send_to, c.value])).toEqual([[to("addToCart"), 300], [to("beginCheckout"), 300]]);
  });

  it("counts calls, emails and directions as 0 shillings", () => {
    tap("tel:+254119556688");
    tap("mailto:hello@example.com?subject=Hi");
    tap(GOOGLE_DIRECTIONS_URL);
    expect(sent().map((c) => [c.send_to, c.value])).toEqual([[to("phone"), 0], [to("email"), 0], [to("directions"), 0]]);
    expect(metaContact).toHaveBeenCalledTimes(1);
  });

  it("tells the store about calls and directions, with a code of their own, but not emails", () => {
    const post = vi.mocked(apiFetch);
    post.mockClear();
    tap("tel:+254700000000");
    tap(GOOGLE_DIRECTIONS_URL);
    tap("mailto:hello@example.com");
    const bodies = post.mock.calls.map(([url, init]) => [url, (init as { json: { kind: string; code: string } }).json] as const);
    expect(bodies.map(([, b]) => b.kind)).toEqual(["CALL", "DIRECTIONS"]);
    for (const [url, b] of bodies) {
      expect(url).toBe("/api/v1/public/marketing/contact-click");
      expect(b.code).toMatch(/^[23456789A-HJKMNP-TV-Z]{6}$/);
    }
    post.mockClear();
    window.history.pushState({}, "", "/admin/orders");
    tap("tel:+254700000000");
    expect(post).not.toHaveBeenCalled();
    window.history.pushState({}, "", "/");
  });

  it("counts a WhatsApp chat with us, but not a share", () => {
    trackedWhatsAppHref("https://wa.me/?text=look");
    expect(sent()).toHaveLength(0);
    trackedWhatsAppHref("https://wa.me/254119556688");
    expect(sent().map((c) => c.send_to)).toEqual([to("whatsapp")]);
  });

  it("ignores other links", () => {
    expect(contactKind("mailto:?subject=Look")).toBeNull();
    expect(contactKind("https://www.google.com/search?q=maps")).toBeNull();
    tap("https://momentspackaging.com/products");
    expect(sent()).toHaveLength(0);
  });

  it.each(["/admin/orders", "/staff", "/confirm/secret"])("sends nothing from %s", (path) => {
    window.history.pushState({}, "", path);
    tap("tel:+254119556688");
    trackedWhatsAppHref("https://wa.me/254119556688");
    expect(sent()).toHaveLength(0);
    expect(metaContact).not.toHaveBeenCalled();
  });
});
