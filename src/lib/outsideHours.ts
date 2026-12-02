/**
 * The "we're closed" message is composed by the store backend from its own server clock at
 * payment time (null until the order is paid). The shop only displays it; it must never work
 * out hours, days or times from the device clock.
 */
export function cleanOutsideHoursMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}
