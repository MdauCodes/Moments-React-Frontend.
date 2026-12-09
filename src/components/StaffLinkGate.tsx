import { useEffect, useState } from "react";
import { StaffBounceStop } from "@/components/StaffBounceStop";
import { STAFF_ADDRESSES } from "@/config/staff";
import { isTestHost } from "@/lib/apiHost";
import {
  STAFF_LINK_USED_KEY,
  STAFF_REDIRECT_TEXT,
  safeAdminNext,
  staffGoUrl,
  staffLinkUrl,
} from "@/lib/staffLink";
import { allowStaffBounce } from "@/lib/staffBounce";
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

/**
 * Send the browser to the staff sign-in straight away. On a test host the bounce guard may refuse (sign-in keeps
 * coming back): then nothing happens and this returns false, so the caller shows StaffBounceStop.
 */
export function redirectToStaffSignIn(wantedPath?: string): boolean {
  if (!allowStaffBounce()) return false;
  window.location.replace(staffLinkFor(wantedPath));
  return true;
}

/** /login and /admin/login: no form, no overlay; an immediate redirect to the staff sign-in. */
export function StaffLinkGate({ wantedPath }: { wantedPath?: string }) {
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    if (!redirectToStaffSignIn(wantedPath)) setStopped(true);
  }, [wantedPath]);
  if (stopped) return <StaffBounceStop onRetry={() => setStopped(!redirectToStaffSignIn(wantedPath))} />;
  return (
    <p role="status" className="p-6 text-sm">
      {STAFF_REDIRECT_TEXT}
    </p>
  );
}
