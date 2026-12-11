/**
 * The one saving rule for combo cards, the combo page and its products table (owner, 11 Dec 2026):
 * under KES 100 a shilling figure looks tiny, so show the percent ("5% off"); at KES 100 and over show the shillings
 * ("Save KSh 735").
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

/** "5% off" under KES 100, "Save KSh 735" from KES 100; null when there is no saving. */
export function savingText({ price, saving, percent }: SavingInput): string | null {
  const p = Number(price ?? 0);
  const s = saving != null ? Number(saving) : percent != null ? (p * Number(percent)) / 100 : 0;
  const per = percent != null ? Number(percent) : p > 0 ? (s / (p + s)) * 100 : 0;
  if (!(s > 0) && !(per > 0)) return null;
  // never "0% off" or "Save KSh 0" (owner): a saving too small to show is shown as none
  const percentText = Math.round(per * 10) / 10 > 0 ? `${pct(per)} off` : null;
  if (p < SHILLINGS_FROM) return percentText;
  return Math.round(s) > 0 ? `Save ${ksh(s)}` : percentText;
}
