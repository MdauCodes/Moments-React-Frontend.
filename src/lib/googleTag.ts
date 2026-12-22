// Google Tag Manager loader (container GTM-PTPN94NN: Google Ads conversion measurement and
// whatever else the owner sets up in Tag Manager). Rendered/driven by src/components/GoogleTag.tsx.
//
// Google Consent Mode v2 (Kenya Data Protection Act 2019: opt-in before non-essential tracking):
// - Tag Manager ALWAYS loads, but first gets consent "default" = denied for all four signals. While
//   denied, Google's tags send no cookies or identifiers, only cookieless pings (which is what lets
//   Google Ads model conversions for visitors who say no). wait_for_update gives a stored "accepted"
//   choice time to reach the tags before they first fire.
// - "Accept all" (now, or remembered from an earlier visit) sends consent "update" = granted.
//   "Only essentials" changes nothing: it stays denied.
// - The Meta Pixel (src/lib/metaPixel.ts) is NOT affected: it still starts only after "Accept all".
// - Only the live storefront loads it; staging, previews and local builds would pollute the data.
//   To test on another host on purpose, run localStorage.setItem("mpk_google_tag_debug", "1").
// - Staff areas never start it.
import { hasAcceptedCookies } from "@/lib/cookieConsent";

export const GTM_ID = "GTM-PTPN94NN";

const TRACKED_HOSTS = new Set(["momentspackaging.com", "www.momentspackaging.com"]);
const UNTRACKED_PREFIXES = ["/admin", "/staff", "/style-guide", "/confirm"];

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let active = false;

export function isTrackedPath(pathname: string): boolean {
  return !UNTRACKED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function hostAllowed(): boolean {
  if (TRACKED_HOSTS.has(window.location.hostname)) return true;
  try {
    return window.localStorage.getItem("mpk_google_tag_debug") === "1";
  } catch {
    return false;
  }
}

export function isGoogleTagActive(): boolean {
  return active;
}

const CONSENT_KEYS = ["ad_storage", "analytics_storage", "ad_user_data", "ad_personalization"] as const;

function consentState(value: "granted" | "denied") {
  return Object.fromEntries(CONSENT_KEYS.map((k) => [k, value]));
}

/** Visitor chose "Accept all": tell the Google tags they may use cookies and identifiers. */
export function grantGoogleConsent(): void {
  if (typeof window === "undefined" || !window.gtag) return;
  window.gtag("consent", "update", consentState("granted"));
}

/**
 * Google's Tag Manager snippet with Consent Mode v2. Safe to call any number of times and from any
 * page: it starts once, on the live storefront only. Order matters and is: gtag() defined, consent
 * default (denied), consent update (granted) when an earlier "Accept all" is remembered, and only
 * then Tag Manager's own start event and gtm.js.
 */
export function startGoogleTag(): void {
  if (
    active ||
    typeof window === "undefined" ||
    !hostAllowed() ||
    !isTrackedPath(window.location.pathname)
  )
    return;
  active = true;
  const dataLayer = (window.dataLayer = window.dataLayer || []);
  // gtag() as in the snippet the owner was given, so tags that call it directly work too.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    dataLayer.push(arguments);
  };
  window.gtag("consent", "default", { ...consentState("denied"), wait_for_update: 500 });
  if (hasAcceptedCookies()) grantGoogleConsent();
  window.gtag("js", new Date());
  // Tag Manager's own start event: without it, triggers such as "All pages" never fire.
  dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(script);
}

/**
 * The site never reloads between pages, so each in-app navigation is announced to Tag Manager as
 * a "virtual_page_view" event (use a Custom Event trigger on it, or the built-in History Change
 * trigger). Staff areas are skipped.
 */
export function trackGooglePageView(pathname: string): void {
  if (!active || !isTrackedPath(pathname)) return;
  window.dataLayer?.push({
    event: "virtual_page_view",
    page_path: pathname,
    page_location: window.location.href,
    page_title: document.title,
  });
}
