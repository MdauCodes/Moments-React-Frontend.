// Google Ads conversions for the Moments account (AW-18572817278), sent straight from the shop. The
// Google tag itself is loaded by Tag Manager (src/lib/googleTag.ts); these calls only name which
// conversion happened. Each label belongs to one conversion action in Google Ads > Goals.
//
// Rules:
// - Only "Website purchase" steers bidding. The others are for reporting, so they count once per ad click.
// - Only goods money is a value: purchases, carts and checkouts in KES. A click or an enquiry is sent as 0,
//   so it can never look like income.
// - No personal data is sent, and Consent Mode decides what Google may store.
// - Nothing is sent from staff areas, the private /confirm page, staging or local builds.
import { postContactClick } from "@/lib/contactClick";
import { metaContact } from "@/lib/metaEvents";
import { isGoogleTagActive, isTrackedPath, startGoogleTag } from "@/lib/googleTag";

const ADS_ID = "AW-18572817278";

export const CONVERSION_LABELS = {
  purchase: "zt_ZCJ7Yv9IdEP7mmphF",
  enquiry: "aMpvCKHYv9IdEP7mmphF",
  whatsapp: "jN-kCKTYv9IdEP7mmphF",
  phone: "OcLeCKfYv9IdEP7mmphF",
  email: "y1AFCKrYv9IdEP7mmphF",
  addToCart: "rzpdCK3Yv9IdEP7mmphF",
  beginCheckout: "Wh_GCLDYv9IdEP7mmphF",
  directions: "Q9RpCLPYv9IdEP7mmphF",
} as const;

export type GoogleConversion = keyof typeof CONVERSION_LABELS;

/** Tell Google Ads a conversion happened. Never throws: counting must not get in a customer's way. */
export function googleConversion(kind: GoogleConversion, value = 0, transactionId?: string): void {
  try {
    if (typeof window === "undefined" || !isTrackedPath(window.location.pathname)) return;
    startGoogleTag();
    if (!isGoogleTagActive()) return;
    window.gtag?.("event", "conversion", {
      send_to: `${ADS_ID}/${CONVERSION_LABELS[kind]}`,
      value: Number.isFinite(value) ? Math.round(value * 100) / 100 : 0,
      currency: "KES",
      ...(transactionId ? { transaction_id: transactionId } : {}),
    });
  } catch {
    /* ignore */
  }
}

/** What a link does when tapped, or null when it is not a way to contact or visit us.
 *  WhatsApp is counted in whatsappRef.ts, which also covers chats opened without a link. */
export function contactKind(href: string): "phone" | "email" | "directions" | null {
  if (/^tel:\+?\d/i.test(href)) return "phone";
  // mailto:?subject=... is "share with someone", not an email to us.
  if (/^mailto:[^?]+@/i.test(href)) return "email";
  if (/^https:\/\/www\.google\.com\/maps\/dir\//i.test(href)) return "directions";
  return null;
}

/** One listener for every call, email and directions link on the page. Returns how to remove it. */
export function installContactClicks(doc: Document = document): () => void {
  const onClick = (e: Event) => {
    if (e.type === "auxclick" && (e as MouseEvent).button !== 1) return;
    const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    const kind = link && contactKind(link.href);
    if (!kind) return;
    googleConversion(kind);
    const { pathname } = window.location;
    if (!isTrackedPath(pathname)) return;
    if (kind === "phone") {
      metaContact("phone");
      postContactClick("CALL", pathname);
    } else if (kind === "directions") {
      postContactClick("DIRECTIONS", pathname);
    }
  };
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("auxclick", onClick, true);
  return () => {
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("auxclick", onClick, true);
  };
}
