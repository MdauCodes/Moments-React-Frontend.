import { useEffect } from "react";
import { STAFF_ADDRESSES } from "@/config/staff";
import { isTestHost } from "@/lib/apiHost";
import {
  STAFF_LINK_USED_KEY,
  STAFF_REDIRECT_TEXT,
  safeAdminNext,
  staffGoUrl,
  staffLinkUrl,
} from "@/lib/staffLink";
import { staffTestGoFor } from "@/lib/testPlatform";

export function hasUsedStaffLink(): boolean {
  try {
    return window.localStorage.getItem(STAFF_LINK_USED_KEY) === "1";
  } catch {
    return false;
  }
}

/** Where a staff person goes: the staff sign-in, carrying the page they wanted (default /admin). */
export function staffLinkFor(wantedPath: string = "/admin"): string {
  // Test staff site: the live staff site's deep link straight back into this test page (after sign-in).
  if (isTestHost(window.location.hostname)) {
    if (staffTestGoFor(wantedPath.split("?")[0]) === "combos-test")
      return staffGoUrl(STAFF_ADDRESSES.staffUrl, "combos-test");
    // Never back to /admin/login or the callback (that would loop): those become /admin.
    return staffGoUrl(STAFF_ADDRESSES.staffUrl, "test-shop-admin", safeAdminNext(wantedPath, "/admin"));
  }
  return staffLinkUrl(STAFF_ADDRESSES.staffUrl, window.location.origin, wantedPath);
}

/** Send the browser to the staff sign-in straight away. */
export function redirectToStaffSignIn(wantedPath?: string): void {
  window.location.replace(staffLinkFor(wantedPath));
}

/** /login and /admin/login: no form, no overlay; an immediate redirect to the staff sign-in. */
export function StaffLinkGate({ wantedPath }: { wantedPath?: string }) {
  useEffect(() => {
    redirectToStaffSignIn(wantedPath);
  }, [wantedPath]);
  return (
    <p role="status" className="p-6 text-sm">
      {STAFF_REDIRECT_TEXT}
    </p>
  );
}
