import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { CONSENT_KEY } from "@/lib/cookieConsent";
import { isTaggedCampaignSession } from "@/lib/marketingAttribution";

import { Cookie, X } from "lucide-react";

const STORAGE_KEY = CONSENT_KEY;
const FIRST_VISIT_KEY = "mpk_first_visit_at";
type Choice = "accepted" | "rejected";

// Delay before the banner appears for a first-time visitor — long enough that it doesn't greet
// someone the instant the page loads, short enough that it is seen before they leave. It was 3
// minutes, which most visitors never reached, so the pixel almost never loaded and Meta could not
// learn from the visits that came from ads. Visitors who arrive from a TAGGED link (an ad) are
// asked immediately. Doesn't weaken the compliance story: no cookie/analytics call fires until
// "accepted" either way (see the mpk:cookies-accepted event below), so this only changes when we
// ASK, not what is allowed before the answer.
const SHOW_AFTER_MS = 15 * 1000;

/** This component is mounted separately by SiteLayout, DashboardLayout AND routes/index.tsx —
 *  three independent instances that unmount/remount as the visitor navigates between
 *  differently-laid-out pages. A plain per-mount setTimeout would reset every time that happens,
 *  so "15 seconds on the site" could never actually elapse for anyone who navigates. sessionStorage
 *  makes the elapsed time survive across those remounts (and tabs closing mid-session correctly
 *  restarts the clock on the next visit, since it's session-scoped, not persistent). */
function msUntilShow(): number {
  if (typeof window === "undefined") return SHOW_AFTER_MS;
  if (isTaggedCampaignSession()) return 0;
  try {
    const existing = window.sessionStorage.getItem(FIRST_VISIT_KEY);
    const firstVisitAt = existing ? Number(existing) : Date.now();
    if (!existing) window.sessionStorage.setItem(FIRST_VISIT_KEY, String(firstVisitAt));
    return Math.max(0, SHOW_AFTER_MS - (Date.now() - firstVisitAt));
  } catch {
    return SHOW_AFTER_MS;
  }
}

/**
 * Lightweight, non-modal cookie consent banner. Stays pinned to the bottom
 * of the viewport until the visitor makes a choice — disruptive enough to
 * get acknowledged, but never blocks the page or its content.
 *
 * Satisfies the Kenya Data Protection Act (2019) requirement for explicit,
 * informed opt-in before non-essential cookies / analytics are set.
 */
export function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let already: boolean;
    try {
      already = !!window.localStorage.getItem(STORAGE_KEY);
    } catch {
      already = false;
    }
    if (already) return;
    const timer = window.setTimeout(() => setVisible(true), msUntilShow());
    return () => window.clearTimeout(timer);
  }, []);

  const decide = (choice: Choice) => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ choice, at: new Date().toISOString() }),
      );
    } catch { /* ignore */ }
    setVisible(false);
    // Hook for analytics: only initialise if accepted
    if (choice === "accepted") {
      window.dispatchEvent(new CustomEvent("mpk:cookies-accepted"));
    }
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie consent"
      /* Purely a marker for the engagement gate (components/engagement/EngagementPrompts.tsx):
         while a consent choice is still outstanding, no optional marketing prompt may open on
         top of it. Nothing about this banner's timing, wording or behaviour changes —
         it is a legal element and stays exactly as it is; it simply now takes precedence over
         the things that are not. */
      data-mpk-overlay="cookie-consent"
      className="fixed inset-x-0 z-[120] px-2 pb-2 sm:px-5 sm:pb-5 pointer-events-none"
      /* Sits above the phone tab bar and a combo page's "Add to cart" bar, so both can be used before a choice is made. */
      style={{ bottom: "calc(var(--bottom-nav-height, 0px) + var(--combo-bar-height, 0px))" }}
    >
      {/* Phone: a short bar (about a sixth of the screen) so the price and the Add buttons stay
          visible. From sm up it is the fuller card with the title and the icon. */}
      <div className="pointer-events-auto mx-auto max-w-3xl rounded-xl border border-border bg-card/95 p-2.5 shadow-2xl backdrop-blur supports-[backdrop-filter]:bg-card/85 sm:rounded-2xl sm:p-5">
        <div className="flex items-start gap-3">
          <div className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/15 text-accent sm:grid">
            <Cookie className="h-4.5 w-4.5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="hidden text-sm font-semibold text-foreground sm:block">
              Cookies and your privacy
            </p>
            <p className="text-[12px] leading-snug text-muted-foreground sm:mt-1 sm:text-[13px] sm:leading-relaxed">
              <span className="sm:hidden">
                We use cookies to run the site and see how it is used.{" "}
              </span>
              <span className="hidden sm:inline">
                We use cookies to keep our website running smoothly, improve your shopping
                experience, and understand how visitors use our site. We respect your privacy and
                only use cookies as described in our{" "}
              </span>
              <Link to="/privacy" className="text-foreground underline underline-offset-2 sm:no-underline sm:hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-3">
              <button
                onClick={() => decide("accepted")}
                className="inline-flex flex-1 items-center justify-center rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:flex-none"
              >
                Accept all
              </button>
              <button
                onClick={() => decide("rejected")}
                className="inline-flex flex-1 items-center justify-center rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground transition hover:bg-secondary sm:flex-none"
              >
                Only essentials
              </button>
              <Link
                to="/privacy"
                className="ml-auto hidden text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline sm:inline"
              >
                Read our Privacy Policy
              </Link>
            </div>
          </div>
          <button
            onClick={() => decide("rejected")}
            aria-label="Dismiss — only essential cookies"
            className="hidden h-7 w-7 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground sm:grid"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
