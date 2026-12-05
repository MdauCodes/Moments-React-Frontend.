import { apiUrl } from "@/config/api";
import { STAFF_ADDRESSES } from "@/config/staff";
import { isTestHost } from "@/lib/apiHost";
import { staffGoUrl } from "@/lib/staffLink";
import { TEST_PASS_KEY, parseStoredPass, type TestPass } from "@/lib/testPlatform";

export function readPass(): TestPass | null {
  try {
    return parseStoredPass(window.localStorage.getItem(TEST_PASS_KEY));
  } catch {
    return null;
  }
}
export function writePass(p: TestPass): void {
  try {
    window.localStorage.setItem(TEST_PASS_KEY, JSON.stringify({ pass: p.pass, expiresAt: p.expiresAt ?? null }));
  } catch {
    /* storage blocked */
  }
}
export function clearPass(): void {
  try {
    window.localStorage.removeItem(TEST_PASS_KEY);
  } catch {
    /* ignore */
  }
}

async function postForPass(path: string, body: unknown): Promise<TestPass> {
  const res = await fetch(apiUrl(path), {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`test pass refused (${res.status})`);
  const data = (await res.json()) as Partial<TestPass>;
  if (typeof data.pass !== "string" || !data.pass) throw new Error("no pass in the answer");
  return { pass: data.pass, expiresAt: data.expiresAt ?? null };
}

/** shop-test /auth/test-callback: the staff site's code -> a pass. */
export const passFromHandoff = (code: string) =>
  postForPass("/api/v1/auth/test-handoff", { code, as: "pass" });

/** shop-test /auth/test-pass: the combos test page's one-time code -> a pass. */
export const passFromRedeem = (code: string) => postForPass("/api/v1/auth/test-pass/redeem", { code });

/** "ok": the store accepts the pass; "refused": it does not (401/403/404); "error": no answer. */
export async function checkPass(pass: string): Promise<"ok" | "refused" | "error"> {
  try {
    const res = await fetch(apiUrl("/api/v1/auth/test-pass/check"), {
      method: "GET",
      credentials: "omit",
      headers: { "X-Test-Pass": pass },
    });
    if (res.ok) return "ok";
    return res.status === 401 || res.status === 403 || res.status === 404 ? "refused" : "error";
  } catch {
    return "error";
  }
}

/** The live staff site deep link back into this test shop page. */
export function shopTestSignInUrl(pathAndQuery: string): string {
  return staffGoUrl(STAFF_ADDRESSES.staffUrl, "test-shop", pathAndQuery);
}

export function onTestHost(): boolean {
  return typeof window !== "undefined" && isTestHost(window.location.hostname);
}

export function inFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}
