import { isChristmasSeason } from "./season.ts";

const EXCLUDED = ["/admin", "/staff", "/combos-test"];

/** Pure rule: season (or preview flag) on, and never on admin/staff/test pages. */
export function christmasActive(
  pathname: string,
  search: string,
  now: Date,
  flagged: boolean,
): boolean {
  if (EXCLUDED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return false;
  return flagged || new URLSearchParams(search).get("xmas") === "1" || isChristmasSeason(now);
}
