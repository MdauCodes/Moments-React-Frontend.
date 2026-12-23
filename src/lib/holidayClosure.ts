/**
 * Days the whole team is away. Same closures as HOLIDAYS in the store backend's
 * BusinessHoursConfig.java; change both together. Times are Nairobi time (+03:00), so the
 * visitor's own time zone never matters.
 */
export type HolidayClosure = {
  /** Dates the shop is closed, in words. */
  closed: string;
  /** Orders paid from this moment wait until the team is back. */
  from: string;
  fromText: string;
  /** Opening time on the first day back. */
  until: string;
  back: string;
};

const CLOSURES: HolidayClosure[] = [
  {
    closed: "Friday 25 to Sunday 27 December",
    from: "2026-12-24T18:00:00+03:00",
    fromText: "6pm on Thursday 24 December",
    until: "2026-12-28T08:20:00+03:00",
    back: "Monday 28 December",
  },
  {
    closed: "Friday 1 to Sunday 3 January",
    from: "2026-12-31T18:00:00+03:00",
    fromText: "6pm on Thursday 31 December",
    until: "2027-01-04T08:20:00+03:00",
    back: "Monday 4 January",
  },
];

/** The closure running now, or the next one coming. Null once the last one is over. */
export function nextClosure(now: Date): HolidayClosure | null {
  return CLOSURES.find((c) => now.getTime() < Date.parse(c.until)) ?? null;
}

/** The closure running now: an order paid at this moment waits until the team is back. */
export function currentClosure(now: Date): HolidayClosure | null {
  const c = nextClosure(now);
  return c && now.getTime() >= Date.parse(c.from) ? c : null;
}

/** What customers read, before and during a closure. Null when there is nothing to say. */
export function holidayMessage(now: Date): string | null {
  const c = nextClosure(now);
  if (!c) return null;
  if (currentClosure(now)) {
    return `Our team is away for the holidays. You can still order and pay now. We will prepare your order from ${c.back}, then deliver it or have it ready for pickup.`;
  }
  return `We are closed ${c.closed}. Orders paid after ${c.fromText} will be prepared from ${c.back}, then delivered or ready for pickup.`;
}
