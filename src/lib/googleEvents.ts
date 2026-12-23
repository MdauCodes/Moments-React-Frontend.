// Google ecommerce events (GA4 schema) pushed to the dataLayer, fired at the same moments as the
// Meta events in src/lib/metaEvents.ts: view_item, add_to_cart, begin_checkout, purchase.
// Tag Manager (GTM-PTPN94NN) turns these into Google Ads / GA4 tags.
//
// Rules:
// - Pushing to the dataLayer works whether or not the visitor accepted cookies. Google Consent Mode
//   (src/lib/googleTag.ts) decides what the tags may store; the events themselves carry no personal data.
// - The only personal data is `user_data` (email, phone) on purchase, for Enhanced Conversions, and it is
//   added ONLY when the visitor accepted marketing cookies.
// - `item_id` is the product UUID, same as Meta's content_ids. `value` is in KES. For purchase it is what the
//   customer paid for the products, excluding delivery (same figure as the Meta Purchase).
// - `{ ecommerce: null }` is pushed before each event so one event's items never leak into the next.
import { hasAcceptedCookies } from "@/lib/cookieConsent";
import { googleConversion } from "@/lib/googleConversions";
import { startGoogleTag } from "@/lib/googleTag";
import { isValidKenyanPhone, normalizePhone } from "@/lib/kenyanPhone";

const CURRENCY = "KES";
const PURCHASED_KEY = "mpk_google_purchased_v1";

export interface GoogleItem {
  item_id: string;
  item_name: string;
  price: number;
  quantity: number;
}

/** What call sites hand over: price is the price of ONE unit. */
export interface GoogleLine {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const safe = (n: number | null | undefined) => (Number.isFinite(n) ? round2(Number(n)) : 0);

function toItems(lines: GoogleLine[]): GoogleItem[] {
  return lines
    .filter((l) => l.productId)
    .map((l) => ({
      item_id: l.productId,
      item_name: l.name,
      price: safe(l.price),
      quantity: l.quantity,
    }));
}

function push(event: string, ecommerce: Record<string, unknown>, extra?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  // Make sure Consent Mode's "default: denied" is in the dataLayer before the first event (no-op once started,
  // on staging and in staff areas).
  startGoogleTag();
  const layer = (window.dataLayer = window.dataLayer || []);
  layer.push({ ecommerce: null });
  layer.push({ event, ecommerce: { currency: CURRENCY, ...ecommerce }, ...extra });
}

/** A product page was viewed. */
export function googleViewItem(p: { id: string; name: string; price?: number | null }) {
  const price = safe(p.price);
  push("view_item", {
    value: price,
    items: toItems([{ productId: p.id, name: p.name, price, quantity: 1 }]),
  });
}

/** Anything went into the cart (CartContext.addItem). `value` is the line total, `units` the pieces. */
export function googleAddToCart(line: { productId: string; name: string; units: number; value: number }) {
  const units = line.units > 0 ? line.units : 1;
  push("add_to_cart", {
    value: safe(line.value),
    items: toItems([
      { productId: line.productId, name: line.name, price: line.value / units, quantity: units },
    ]),
  });
  googleConversion("addToCart", line.value);
}

/** A whole combo went into the cart. value = the combo price the customer pays. One event per combo. */
export function googleAddComboToCart(combo: { name: string; lines: GoogleLine[]; value: number }) {
  const items = toItems(combo.lines);
  if (items.length === 0) return;
  push("add_to_cart", { value: safe(combo.value), items });
  googleConversion("addToCart", combo.value);
}

/** The checkout page opened with items in the cart. */
export function googleBeginCheckout(lines: GoogleLine[], value: number) {
  const items = toItems(lines);
  if (items.length === 0) return;
  push("begin_checkout", { value: safe(value), items });
  googleConversion("beginCheckout", value);
}

/** Enhanced Conversions data: lower-case email and the phone in E.164 (+2547...). Empty when there is none. */
function userData(contact: { email?: string; phone?: string }) {
  const data: { email?: string; phone_number?: string } = {};
  const email = contact.email?.trim().toLowerCase();
  if (email && email.includes("@")) data.email = email;
  if (contact.phone && isValidKenyanPhone(contact.phone)) data.phone_number = normalizePhone(contact.phone);
  return data;
}

/**
 * Payment was confirmed in the browser. Pushed at most once per order reference (remembered in
 * localStorage), so polling, refreshes and revisits can't double-count; Google also de-duplicates
 * on transaction_id. `user_data` is added only when marketing cookies were accepted.
 */
export function googlePurchase(order: {
  reference: string;
  value: number;
  lines: GoogleLine[];
  email?: string;
  phone?: string;
}) {
  try {
    const done: string[] = JSON.parse(window.localStorage.getItem(PURCHASED_KEY) ?? "[]");
    if (done.includes(order.reference)) return;
    window.localStorage.setItem(
      PURCHASED_KEY,
      JSON.stringify([...done, order.reference].slice(-30)),
    );
  } catch {
    /* storage unavailable: Google's own de-duplication on transaction_id still applies */
  }
  const data = hasAcceptedCookies() ? userData(order) : {};
  push(
    "purchase",
    {
      transaction_id: order.reference,
      value: safe(order.value),
      items: toItems(order.lines),
    },
    Object.keys(data).length > 0 ? { user_data: data } : undefined,
  );
  googleConversion("purchase", order.value, order.reference);
}
