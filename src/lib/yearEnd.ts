// One campaign, in Nairobi time. Do not repeat the 2026 copy every December.
const start = Date.parse("2026-12-31T00:00:00+03:00");
const end = Date.parse("2027-01-07T00:00:00+03:00");

export function greetingWindow(now: number) {
  if (now < start) return { active: false, next: start };
  if (now < end) return { active: true, next: end };
  return { active: false, next: null };
}
