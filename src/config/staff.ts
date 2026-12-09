import { isTestHost } from "@/lib/apiHost";
import { DEFAULT_ADDRESSES, isLocalHost, isStaffMode, type StaffAddresses } from "@/lib/staffLink";

const env = import.meta.env;

export const STAFF_ADDRESSES: StaffAddresses = {
  crmUrl: (env.VITE_CRM_URL as string | undefined) || DEFAULT_ADDRESSES.crmUrl,
  shopUrl: (env.VITE_SHOP_URL as string | undefined) || DEFAULT_ADDRESSES.shopUrl,
  staffUrl: (env.VITE_STAFF_URL as string | undefined) || DEFAULT_ADDRESSES.staffUrl,
  testCrmUrl:
    (env.VITE_TEST_CRM_URL as string | undefined) || DEFAULT_ADDRESSES.testCrmUrl,
  testStaffUrl:
    (env.VITE_TEST_STAFF_URL as string | undefined) || DEFAULT_ADDRESSES.testStaffUrl,
  testShopUrl:
    (env.VITE_TEST_SHOP_URL as string | undefined) || DEFAULT_ADDRESSES.testShopUrl,
};

export const TEST_PHONE_URL: string =
  (env.VITE_TEST_PHONE_URL as string | undefined) || "https://test-phone.momentspackaging.com/";

export const CORE_API_URL: string =
  (env.VITE_CORE_API_URL as string | undefined) || "https://core.momentspackaging.com";

export function inStaffMode(): boolean {
  if (typeof window === "undefined") return false;
  return isStaffMode(window.location.hostname, env.VITE_APP_MODE as string | undefined);
}

/** Paths the test staff site serves with the shop app (store admin pages and the combos test, test store). */
export const TEST_STAFF_APP_PATHS = ["/admin", "/combos-test"];

/** True on the test staff site (or locally) for the store admin paths; never on the live staff site. */
export function testStaffShowsApp(hostname: string, pathname: string): boolean {
  if (!isTestHost(hostname) && !isLocalHost(hostname)) return false;
  return TEST_STAFF_APP_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** "Switch app": the staff site's chooser. */
export function staffChooseUrl(): string {
  return `${STAFF_ADDRESSES.staffUrl.replace(/[/]+$/, "")}/choose`;
}
