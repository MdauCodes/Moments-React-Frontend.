import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import {
  grantGoogleConsent,
  isGoogleTagActive,
  startGoogleTag,
  trackGooglePageView,
} from "@/lib/googleTag";

/**
 * Drives Google Tag Manager (loader in src/lib/googleTag.ts). Unlike the Meta Pixel it always
 * loads, under Consent Mode: everything starts denied and "Accept all" (now, or remembered from an
 * earlier visit) switches it to granted. Also tells Tag Manager about each in-app page change.
 */
export function GoogleTag() {
  const { pathname } = useLocation();
  const firstPath = useRef(true);

  useEffect(() => {
    startGoogleTag();
    // "Accept all": start() is a no-op when already running, so grant afterwards either way.
    const onAccepted = () => {
      startGoogleTag();
      grantGoogleConsent();
    };
    window.addEventListener("mpk:cookies-accepted", onAccepted);
    return () => window.removeEventListener("mpk:cookies-accepted", onAccepted);
  }, []);

  useEffect(() => {
    // The first page is covered by Tag Manager's own start event; later ones come from here.
    if (firstPath.current) {
      firstPath.current = false;
      return;
    }
    if (isGoogleTagActive()) trackGooglePageView(pathname);
    else startGoogleTag(); // e.g. they landed on a staff page first
  }, [pathname]);

  return null;
}
