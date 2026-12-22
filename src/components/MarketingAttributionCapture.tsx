import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { captureMarketingTouch, postMarketingTouch } from "@/lib/marketingAttribution";

/** Mounted once at the app root (App.tsx, beside ReferralCapture). Records how the visitor
 *  arrived — see src/lib/marketingAttribution.ts. Staff areas are never recorded. */
export function MarketingAttributionCapture() {
  const { pathname, search } = useLocation();
  const firstRun = useRef(true);

  useEffect(() => {
    const isFirstLoad = firstRun.current;
    firstRun.current = false;
    if (pathname.startsWith("/admin") || pathname.startsWith("/staff")) return;
    // Opened from a WhatsApp message to check an order: that is not how the visitor found us, and
    // counting it would replace the ad or search that did.
    if (pathname.startsWith("/confirm")) return;
    const touch = captureMarketingTouch(search, pathname, isFirstLoad);
    if (touch) postMarketingTouch(touch);
  }, [pathname, search]);

  return null;
}
