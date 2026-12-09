// Which store API a page talks to, decided by its own hostname. Pure: no imports, no import.meta, so
// `npm test` (node --test) runs it directly.
//
// Test hosts (5 Dec 2026): shop-test.momentspackaging.com and staff-test.momentspackaging.com (and any
// *.momentspackaging.com host whose first label ends in "-test") use the TEST store. Every other
// momentspackaging.com host uses the LIVE store, unconditionally, as before (see src/config/api.ts).

export const PROD_API_BASE = "https://store-api.momentspackaging.com";
export const TEST_API_BASE = "https://store-test.momentspackaging.com";
export const STAGING_API_BASE = "https://api-staging.momentspackaging.com";

function norm(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.$/, "");
}

/** Any momentspackaging.com host (live or test). */
export function isMomentsHost(hostname: string): boolean {
  const h = norm(hostname);
  return h === "momentspackaging.com" || h.endsWith(".momentspackaging.com");
}

/** A momentspackaging.com host whose first label ends in "-test" (shop-test., staff-test., ...). */
export function isTestHost(hostname: string): boolean {
  const h = norm(hostname);
  if (!h.endsWith(".momentspackaging.com")) return false;
  const first = h.split(".")[0];
  return first.endsWith("-test");
}

/** A live momentspackaging.com host: any momentspackaging.com host that is not a test host. */
export function isProductionHost(hostname: string): boolean {
  return isMomentsHost(hostname) && !isTestHost(hostname);
}

/** The store API for this hostname; anything off momentspackaging.com uses the env value, else staging. */
export function apiBaseFor(hostname: string | undefined, envBase?: string): string {
  if (hostname !== undefined) {
    if (isTestHost(hostname)) return TEST_API_BASE;
    if (isProductionHost(hostname)) return PROD_API_BASE;
  }
  return envBase || STAGING_API_BASE;
}
