import { isTestHost } from "@/lib/apiHost";

/**
 * Bounce guard for the test hosts only. Each automatic trip to the live staff sign-in is counted in
 * sessionStorage; more than BOUNCE_LIMIT trips within BOUNCE_WINDOW_MS means sign-in keeps failing, so the
 * page stops and shows a message instead of looping (each round would issue a new live code).
 * Live hosts never use it: every call there allows the trip and touches nothing.
 */
export const STAFF_BOUNCE_KEY = "moments.staffBounces";
export const BOUNCE_LIMIT = 2;
export const BOUNCE_WINDOW_MS = 2 * 60 * 1000;

function guarded(): boolean {
  return typeof window !== "undefined" && isTestHost(window.location.hostname);
}

function readTimes(now: number): number[] {
  try {
    const raw = JSON.parse(window.sessionStorage.getItem(STAFF_BOUNCE_KEY) ?? "[]");
    return Array.isArray(raw)
      ? raw.filter((t): t is number => typeof t === "number" && now - t >= 0 && now - t < BOUNCE_WINDOW_MS)
      : [];
  } catch {
    return [];
  }
}

/** True when an automatic redirect to the live staff sign-in may go ahead (and counts it). */
export function allowStaffBounce(now: number = Date.now()): boolean {
  if (!guarded()) return true;
  const times = readTimes(now);
  if (times.length >= BOUNCE_LIMIT) return false;
  try {
    window.sessionStorage.setItem(STAFF_BOUNCE_KEY, JSON.stringify([...times, now]));
  } catch {
    /* storage blocked: let the redirect go, as before */
  }
  return true;
}

/** Forget the count: after a successful sign-in lands on a page, or when the person presses Try again. */
export function clearStaffBounces(): void {
  if (!guarded()) return;
  try {
    window.sessionStorage.removeItem(STAFF_BOUNCE_KEY);
  } catch {
    /* nothing stored */
  }
}
