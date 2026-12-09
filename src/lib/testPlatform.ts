// Test platform gates (shop-test / staff-test). Pure: no imports, no import.meta, so `npm test` runs it.
//
// - shop-test (the shop build on a test host): the whole site needs a "test pass" (never a staff session).
//   No usable pass -> the live staff site deep link ?go=test-shop&path=<this path>. Inside the combos test
//   iframe it never bounces to a sign-in: it shows a short message instead.
// - staff-test: any staff page with no test session -> the live staff site ?go=test-shop-admin&path=<path>
//   (go=combos-test for /combos-test).

export const TEST_PASS_KEY = "moments_test_pass";

export interface TestPass {
  pass: string;
  expiresAt?: string | null;
}

/** A stored pass that has a value and has not run out (no expiresAt: the store decides). */
export function passUsable(p: TestPass | null | undefined, now = Date.now()): boolean {
  if (!p || typeof p.pass !== "string" || !p.pass.trim()) return false;
  if (!p.expiresAt) return true;
  const t = Date.parse(p.expiresAt);
  return Number.isNaN(t) ? true : t > now;
}

export function parseStoredPass(raw: string | null): TestPass | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as TestPass;
    return v && typeof v.pass === "string" ? v : null;
  } catch {
    return null;
  }
}

/** The staff site target for a staff-test page. */
export function staffTestGoFor(pathname: string): "combos-test" | "test-shop-admin" {
  return pathname === "/combos-test" || pathname.startsWith("/combos-test/")
    ? "combos-test"
    : "test-shop-admin";
}

export type ShopGate =
  /** Not a test shop: nothing to do (live shop, staff build, localhost). */
  | "off"
  /** /auth/test-callback: swap the staff site's code for a pass. */
  | "callback"
  /** /auth/test-pass: redeem the combos test page's one-time code for a pass. */
  | "redeem"
  /** A pass is stored: check it with the store before showing the site. */
  | "check"
  /** No usable pass: go to the staff site deep link. */
  | "redirect"
  /** No usable pass inside a frame: say so, never bounce to a sign-in. */
  | "frame-no-pass";

export interface ShopGateInput {
  testHost: boolean;
  staffMode: boolean;
  pathname: string;
  pass: TestPass | null;
  inFrame: boolean;
  now?: number;
}

export function shopGate(i: ShopGateInput): ShopGate {
  if (!i.testHost || i.staffMode) return "off";
  if (i.pathname === "/auth/test-callback") return "callback";
  if (i.pathname === "/auth/test-pass") return "redeem";
  if (passUsable(i.pass, i.now)) return "check";
  return i.inFrame ? "frame-no-pass" : "redirect";
}
