/**
 * The one saving rule for combo cards, the combo page and its products table (owner, 11 Dec 2026):
 * show the saving the way it looks like the better deal to the customer (owner, 12 Dec). A saving under KSh 100
 * looks tiny in shillings ("Save KSh 36"), so show the percent ("3% off"); from KSh 100 the shillings look
 * bigger ("Save KSh 1,056" beats "5% off"), so show the shillings.
 */
export const SHILLINGS_FROM = 100;

/** "KSh 1,250": whole shillings with commas. */
export function ksh(n: number | null | undefined): string {
  return `KSh ${Math.round(Number(n ?? 0)).toLocaleString("en-US")}`;
}

/** "5%" or "7.5%". */
function pct(p: number): string {
  const r = Math.round(p * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)}%`;
}

export interface SavingInput {
  /** The price the saving belongs to: a unit price, a line total or a combo total. */
  price: number | null | undefined;
  /** The saving in shillings on that price. */
  saving?: number | null;
  /** The offer in percent. Worked out from price and saving when missing. */
  percent?: number | null;
}

/** "3% off" when the saving is under KSh 100, "Save KSh 735" from KSh 100; null when there is no saving. */
export function savingText({ price, saving, percent }: SavingInput): string | null {
  const p = Number(price ?? 0);
  const s = saving != null ? Number(saving) : percent != null ? (p * Number(percent)) / 100 : 0;
  const per = percent != null ? Number(percent) : p > 0 ? (s / (p + s)) * 100 : 0;
  if (!(s > 0) && !(per > 0)) return null;
  // never "0% off" or "Save KSh 0" (owner): a saving too small to show is shown as none
  const percentText = Math.round(per * 10) / 10 > 0 ? `${pct(per)} off` : null;
  return Math.round(s) >= SHILLINGS_FROM ? `Save ${ksh(s)}` : percentText;
}
