/**
 * Days the whole team is away. Used only on the page AFTER payment: nothing about closing is shown
 * before a customer orders (owner, 23 Dec 2026). Same closures as HOLIDAYS in the store backend's
 * BusinessHoursConfig.java; change both together. Nairobi time (+03:00).
 */
const CLOSURES = [
  // Paid from Thursday 6pm waits until Monday 8:20am.
  { from: "2026-12-24T18:00:00+03:00", until: "2026-12-28T08:20:00+03:00" },
  { from: "2026-12-31T18:00:00+03:00", until: "2027-01-04T08:20:00+03:00" },
];
const DAY_MS = 24 * 60 * 60 * 1000;

/** The team is away now, so nobody is preparing orders. */
export function awayNow(now: Date): boolean {
  return CLOSURES.some((c) => now.getTime() >= Date.parse(c.from) && now.getTime() < Date.parse(c.until));
}

/** Away now or starting within a day, so "within 24 hours" cannot be promised. */
export function awayWithinADay(now: Date): boolean {
  return awayNow(now) || awayNow(new Date(now.getTime() + DAY_MS));
}
