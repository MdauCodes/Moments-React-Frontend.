// Staff link helpers (handover doc 18 §16). Pure functions only: no imports, no import.meta, so
// `npm test` (node --test) runs them directly. Addresses come in as arguments.

export interface StaffAddresses {
  crmUrl: string;
  shopUrl: string;
  staffUrl: string;
  /** The test CRM (the Testing card on the staff site). */
  testCrmUrl: string;
  /** The test staff site (test shop admin and the combos test, against the test store). */
  testStaffUrl: string;
  /** The test shop (customer side, against the test store). */
  testShopUrl: string;
}

export const DEFAULT_ADDRESSES: StaffAddresses = {
  crmUrl: "https://crm.momentspackaging.com",
  shopUrl: "https://momentspackaging.com",
  staffUrl: "https://staff.momentspackaging.com",
  testCrmUrl: "https://crm-test.momentspackaging.com",
  testStaffUrl: "https://staff-test.momentspackaging.com",
  testShopUrl: "https://shop-test.momentspackaging.com",
};

export type HandoffTarget = "CRM" | "STORE_ADMIN" | "TEST_CRM";

export const STAFF_LINK_USED_KEY = "moments_staff_link_used";

/** The one line shown while a staff member is being sent to the staff sign-in. */
export const STAFF_REDIRECT_TEXT = "Taking you to the staff sign-in…";

export function isStaffMode(hostname: string, appMode?: string): boolean {
  const h = hostname.toLowerCase();
  // staff-test. is the test staff site (test store); shop-test. stays the shop.
  return appMode === "staff" || h.startsWith("staff.") || h.startsWith("staff-test.");
}

export function isLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h.endsWith(".localhost");
}

function originOf(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.origin : null;
  } catch {
    return null;
  }
}

export interface ResolvedNext {
  target: HandoffTarget;
  /** Where the callback lives: the origin of the app we are handing over to. */
  origin: string;
  /** Path (+ query) inside that app to land on after the callback. */
  path: string;
}

/**
 * `?next=<full address>` is honoured only when its origin is the CRM, the test CRM or the shop (and, when
 * running locally, any localhost origin). Anything else returns null (ignored).
 */
export function resolveNext(
  next: string | null | undefined,
  addr: StaffAddresses,
  currentHostname: string,
): ResolvedNext | null {
  if (!next) return null;
  let u: URL;
  try {
    u = new URL(next);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  const path = `${u.pathname}${u.search}` || "/";
  const crm = originOf(addr.crmUrl);
  const shop = originOf(addr.shopUrl);
  const shopOrigins = new Set<string>(shop ? [shop] : []);
  if (shop === "https://momentspackaging.com") shopOrigins.add("https://www.momentspackaging.com");
  if (u.origin === crm) return { target: "CRM", origin: u.origin, path };
  const testCrm = originOf(addr.testCrmUrl);
  if (testCrm && u.origin === testCrm) return { target: "TEST_CRM", origin: u.origin, path };
  if (shopOrigins.has(u.origin)) return { target: "STORE_ADMIN", origin: u.origin, path };
  if (isLocalHost(currentHostname) && isLocalHost(u.hostname)) {
    return {
      target: u.pathname.startsWith("/admin") ? "STORE_ADMIN" : "CRM",
      origin: u.origin,
      path,
    };
  }
  return null;
}

/** Callback address for a handover (contract: Addresses). */
export function callbackUrl(
  origin: string,
  target: HandoffTarget,
  code: string,
  nextPath?: string,
): string {
  const base = origin.replace(/\/+$/, "");
  // The test CRM uses the same callback as the live CRM.
  const callback = target === "STORE_ADMIN" ? "/admin/auth/callback" : "/auth/callback";
  const params = new URLSearchParams({ code });
  if (nextPath && nextPath !== "/") params.set("next", nextPath);
  return `${base}${callback}#${params.toString()}`;
}

/** The test staff site's callback: `/auth/test-callback#code=...&next=/admin`. */
export function testCallbackUrl(testStaffUrl: string, code: string, nextPath: string): string {
  const params = new URLSearchParams({ code, next: nextPath });
  return `${testStaffUrl.replace(/\/+$/, "")}/auth/test-callback#${params.toString()}`;
}

// ── Test pages deep link: https://staff.momentspackaging.com/?go=<target>&path=<path> ──────────

export const TEST_GO_TARGETS = ["test-crm", "test-shop", "test-shop-admin", "combos-test"] as const;
export type TestGo = (typeof TEST_GO_TARGETS)[number];

export interface TestGoRequest {
  go: TestGo;
  /** A path on the target site ("/..."), when given and valid. */
  path?: string;
}

/** `?go=` (one of the four targets) and an optional `&path=` that must start with "/" (not "//"). */
export function parseTestGo(search: string): TestGoRequest | null {
  const params = new URLSearchParams(search);
  const go = params.get("go");
  if (!go || !(TEST_GO_TARGETS as readonly string[]).includes(go)) return null;
  const rawPath = params.get("path");
  const path = rawPath && safeLocalNext(rawPath) === rawPath && rawPath !== "/" ? rawPath : undefined;
  return path ? { go: go as TestGo, path } : { go: go as TestGo };
}

/** Where a test-page hand-over lands, given the TEST_CRM code from the store. */
export function testGoUrl(req: TestGoRequest, code: string, addr: StaffAddresses): string {
  switch (req.go) {
    case "test-crm":
      return callbackUrl(addr.testCrmUrl, "TEST_CRM", code, req.path);
    case "test-shop-admin":
      return testCallbackUrl(addr.testStaffUrl, code, req.path ?? "/admin");
    case "combos-test":
      return testCallbackUrl(addr.testStaffUrl, code, "/combos-test");
    case "test-shop":
      return testCallbackUrl(addr.testShopUrl, code, req.path ?? "/deals");
  }
}

/** The staff site deep link that signs in (if needed) and goes straight to a test page. */
export function staffGoUrl(staffUrl: string, go: TestGo, path?: string): string {
  const params = new URLSearchParams({ go });
  if (path && path !== "/") params.set("path", path);
  return `${staffUrl.replace(/\/+$/, "")}/?${params.toString()}`;
}

/** Where the test callback may go: a path on this site ("/..." but not "//..."), else "/". */
export function safeLocalNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return "/";
  if (next.includes("\\") || hasControlChar(next)) return "/";
  return next;
}

/** Parse `#code=...&next=...` from the callback address. */
export function parseCallbackHash(hash: string): { code: string | null; next: string | null } {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const params = new URLSearchParams(raw);
  const code = params.get("code")?.trim() || null;
  const next = params.get("next");
  return { code, next: next ? next : null };
}

/** Only /admin/... paths survive; anything else (other origins, //x, /admin/login, /admin/auth) falls back. */
export function safeAdminNext(
  next: string | null | undefined,
  fallback = "/admin/dashboard",
): string {
  if (!next || !next.startsWith("/admin")) return fallback;
  if (next.startsWith("//") || next.includes("\\") || hasControlChar(next)) return fallback;
  if (next !== "/admin" && !next.startsWith("/admin/") && !next.startsWith("/admin?"))
    return fallback;
  if (/^\/admin\/(login|auth\/callback)(\/|\?|$)/.test(next)) return fallback;
  return next === "/admin" ? fallback : next;
}

/** Staff link with the wanted page carried in `next` (a full address on the shop's own origin). */
export function staffLinkUrl(staffUrl: string, wantedOrigin: string, wantedPath?: string): string {
  const base = staffUrl.replace(/\/+$/, "");
  if (!wantedPath) return `${base}/`;
  return `${base}/?next=${encodeURIComponent(`${wantedOrigin.replace(/\/+$/, "")}${wantedPath}`)}`;
}

const CUSTOMER_ACCOUNT_TYPES = ["INDIVIDUAL_SHOPPER", "BUSINESS"];

/**
 * Is this customer-login answer really a staff account? The store's accountType is the source of
 * truth (customers are INDIVIDUAL_SHOPPER or BUSINESS; anything else is not a customer). The roles
 * set can drift, so it is used only when accountType is absent.
 */
export function isStaffRoles(
  roles: readonly string[] | undefined | null,
  accountType?: string | null,
): boolean {
  if (typeof accountType === "string" && accountType.trim()) {
    return !CUSTOMER_ACCOUNT_TYPES.includes(accountType.trim().toUpperCase());
  }
  return !!roles && (roles.includes("ROLE_STAFF") || roles.includes("ROLE_ADMIN"));
}

/** Decode a JWT's payload (no signature check: only reads claims the server already issued). */
export function decodeJwtClaims(token: unknown): Record<string, unknown> | null {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = decodeURIComponent(
      Array.from(atob(padded), (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""),
    );
    const v = JSON.parse(json);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export interface StaffEvidence {
  /** Access token, when the response body carries one (the store normally uses httpOnly cookies). */
  accessToken?: unknown;
  /** Flags on the user object the login answer returns. */
  isStaff?: unknown;
  staffRole?: unknown;
  roles?: readonly string[] | null;
  accountType?: string | null;
}

/**
 * Is this signed-in account staff? Order: the token's own claims (isStaff, then staffRole), then
 * the same fields on the user object, then accountType/roles as the fallback.
 */
export function isStaffAccount(e: StaffEvidence): boolean {
  const claims = decodeJwtClaims(e.accessToken);
  if (claims) {
    if (claims.isStaff === true) return true;
    if (typeof claims.staffRole === "string" && claims.staffRole.trim()) return true;
  }
  if (e.isStaff === true) return true;
  if (typeof e.staffRole === "string" && e.staffRole.trim()) return true;
  return isStaffRoles(e.roles, e.accountType);
}

/** Where a deliberate store-admin sign-out goes: the staff site, told to really sign out. */
export function staffSignedOutUrl(staffUrl: string): string {
  return `${staffUrl.replace(/\/+$/, "")}/?signedout=1`;
}

/** Does the staff-site address ask for a real sign-out (`?signedout=1`)? */
export function hasSignedOutFlag(search: string): boolean {
  return new URLSearchParams(search).get("signedout") === "1";
}

/** The address (path + query + hash) with `signedout` removed. */
export function withoutSignedOut(pathname: string, search: string, hash = ""): string {
  const params = new URLSearchParams(search);
  params.delete("signedout");
  const q = params.toString();
  return `${pathname}${q ? `?${q}` : ""}${hash}`;
}

/**
 * On the shop (not staff mode) the sign-in cookies are shared with the staff site, so a restored
 * staff user must be treated as signed out there (without logging them out of the staff site).
 */
export function shouldIgnoreRestoredUser(staffMode: boolean, e: StaffEvidence): boolean {
  return !staffMode && isStaffAccount(e);
}

/** Fetch credentials mode for store API calls: a shop that spotted a staff session goes as a true guest. */
export function credentialsFor(guestOnly: boolean): "omit" | "include" {
  return guestOnly ? "omit" : "include";
}

/** USE_STAFF_LINK 403 from /auth/login. */
export function isUseStaffLinkError(status: number | undefined, code: string | undefined): boolean {
  return code === "USE_STAFF_LINK" && (status === undefined || status === 403);
}

// ── Chooser tile rules ──────────────────────────────────────────────────────

function permBare(p: string): string {
  return p.replace(/^PERM\./, "").toUpperCase();
}

/** Store admin is faded when the permissions are empty or only ENQUIRY_*. */
export function storeAdminTileOpen(permissions: readonly string[] | undefined | null): boolean {
  if (!permissions || permissions.length === 0) return false;
  return permissions.some((p) => !permBare(String(p)).startsWith("ENQUIRY_"));
}

function normPerm(p: string): string {
  return p.trim().toUpperCase().replace(/^PERM[._]/, "").replace(/^ROLE_/, "");
}

/**
 * Show the Testing card? Only for PERM_TEST_PLATFORM or SUPER_ADMIN (permission list, role names
 * on the user, or the staff role name, whichever the sign-in answer carries).
 */
export function testingCardOpen(
  permissions: readonly string[] | undefined | null,
  roles?: readonly string[] | null,
  staffRoleName?: string | null,
): boolean {
  const all = [...(permissions ?? []), ...(roles ?? []), ...(staffRoleName ? [staffRoleName] : [])];
  return all.some((p) => {
    const n = normPerm(String(p));
    return n === "TEST_PLATFORM" || n === "SUPER_ADMIN";
  });
}

/** CRM tile: Core's /auth/me answer. 401/403, a missing role or role NONE means faded. */
export function crmTileOpen(status: number, body: unknown): boolean {
  if (status < 200 || status >= 300) return false;
  const b = (body ?? {}) as Record<string, unknown>;
  const user = (b.user ?? {}) as Record<string, unknown>;
  const raw = b.role ?? b.crmRole ?? user.role ?? user.crmRole;
  if (typeof raw !== "string" || !raw.trim()) return false;
  return raw.trim().toUpperCase() !== "NONE";
}

function hasControlChar(v: string): boolean {
  for (let i = 0; i < v.length; i++) if (v.charCodeAt(i) < 32) return true;
  return false;
}
