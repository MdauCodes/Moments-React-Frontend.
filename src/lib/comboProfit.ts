// Pure maths for the staff Combo profit screen. The store is the source of truth; these keep the editor inputs in step.

export type Light = "GREEN" | "AMBER" | "RED" | "NONE";

export const AMBER_BAND = 3;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function roundKsh(n: number): number {
  return Math.round(n);
}

/** KSh = discountableTotal x p / 100, whole shillings. */
export function percentToKsh(discountableTotal: number, percent: number): number {
  return roundKsh((discountableTotal * percent) / 100);
}

/** Percent of price from a KSh figure, 2 dp. Zero when nothing can be discounted. */
export function kshToPercent(discountableTotal: number, ksh: number): number {
  if (!(discountableTotal > 0)) return 0;
  return round2((ksh / discountableTotal) * 100);
}

/** The margin before any discount: sellingTotal - coupons - cost. Null when cost is missing. */
export function marginBeforeDiscount(
  sellingTotal: number,
  coupons: number,
  cost: number | null,
): number | null {
  if (cost == null) return null;
  return sellingTotal - coupons - cost;
}

/** Share of margin = discountKsh / margin before discount x 100. Null when there is no margin to share. */
export function kshToShare(discountKsh: number, baseMargin: number | null): number | null {
  if (baseMargin == null || !(baseMargin > 0)) return null;
  return round2((discountKsh / baseMargin) * 100);
}

/** KSh from a share of margin, whole shillings. Null when there is no margin to share. */
export function shareToKsh(share: number, baseMargin: number | null): number | null {
  if (baseMargin == null || !(baseMargin > 0)) return null;
  return roundKsh((share / 100) * baseMargin);
}

export function shareToPercent(
  discountableTotal: number,
  share: number,
  baseMargin: number | null,
): number | null {
  const ksh = shareToKsh(share, baseMargin);
  return ksh == null ? null : kshToPercent(discountableTotal, ksh);
}

export interface MarginInput {
  sellingTotal: number;
  discountableTotal: number;
  coupons: number;
  cost: number | null;
}

/** Margin left after a given discount percent: (pricePaid - coupons - cost) / pricePaid x 100. */
export function marginAfterPercent(m: MarginInput, percent: number): number | null {
  if (m.cost == null) return null;
  const pricePaid = m.sellingTotal - percentToKsh(m.discountableTotal, percent);
  if (!(pricePaid > 0)) return null;
  return round2(((pricePaid - m.coupons - m.cost) / pricePaid) * 100);
}

export function lightFor(
  marginPercent: number | null | undefined,
  floor: number | null | undefined,
): Light {
  if (floor == null || marginPercent == null) return "NONE";
  if (marginPercent < floor) return "RED";
  if (marginPercent < floor + AMBER_BAND) return "AMBER";
  return "GREEN";
}

export const LIGHT_LABEL: Record<Light, string> = {
  GREEN: "Good profit",
  AMBER: "Profit getting low",
  RED: "Profit too low",
  NONE: "Set lowest profit first",
};

/** 5 -> "5", 7.5 -> "7.5", 7.504 -> "7.5". Percent without trailing zeros, 2 dp at most. */
export function fmtPct(n: number): string {
  return String(round2(n));
}

export function fmtPct1(n: number): string {
  return (Math.round((n + Number.EPSILON) * 10) / 10).toFixed(1);
}

export function fmtKshPlain(n: number): string {
  return `KSh ${Math.round(n).toLocaleString("en-US")}`;
}

export interface DiscountFigures {
  percentOff: number;
  discount: number;
  marginPercent: number | null;
}

export function confirmSentence(before: DiscountFigures, after: DiscountFigures): string {
  const head = `Change discount from ${fmtPct(before.percentOff)}% (${fmtKshPlain(before.discount)}) to ${fmtPct(after.percentOff)}% (${fmtKshPlain(after.discount)})?`;
  if (before.marginPercent == null || after.marginPercent == null)
    return `${head} Margin left cannot be worked out because a cost is missing.`;
  return `${head} Margin left goes from ${fmtPct1(before.marginPercent)}% to ${fmtPct1(after.marginPercent)}%.`;
}

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function obj(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string") {
    try {
      const p = JSON.parse(v);
      if (p && typeof p === "object") return p as Record<string, unknown>;
    } catch {
      /* plain text */
    }
  }
  return {};
}

function side(what: string, v: unknown): string {
  const o = obj(v);
  const parts: string[] = [];
  if (what === "DISCOUNT" || what === "FLOOR_CUT") {
    const p = num(o.percentOff);
    const d = num(o.discount);
    const m = num(o.marginPercent);
    if (p != null) parts.push(`${fmtPct(p)}%${d != null ? ` (${fmtKshPlain(d)})` : ""}`);
    if (m != null) parts.push(`margin ${fmtPct1(m)}%`);
  } else if (what === "FLOOR") {
    const f = num(o.floorPercent);
    parts.push(f == null ? "no floor" : `${fmtPct(f)}%`);
  } else if (what === "COSTS") {
    const c = num(o.cbdDeliveryCost);
    const f = num(o.paymentFeePercent);
    if (c != null) parts.push(`delivery ${fmtKshPlain(c)}`);
    if (f != null) parts.push(`fee ${fmtPct(f)}%`);
  } else if (what === "MARKUP") {
    const p = num(o.markupPercent);
    const on = o.markupOn;
    if (on === false) parts.push("off");
    if (p != null && on !== false) parts.push(`on at ${fmtPct(p)}%`);
    else if (p != null) parts.push(`${fmtPct(p)}%`);
  }
  if (parts.length) return parts.join(", ");
  if (v == null || v === "") return "nothing";
  return typeof v === "string"
    ? v
    : Object.entries(o)
        .map(([k, x]) => `${k} ${String(x)}`)
        .join(", ") || "nothing";
}

const WHAT_LABEL: Record<string, string> = {
  DISCOUNT: "Discount",
  FLOOR: "Profit floor",
  COSTS: "Hidden costs",
  MARKUP: "Online markup",
  FLOOR_CUT: "Discount cut to the floor",
  RULES: "Rules",
};

/** "Discount: 5% (KSh 735), margin 12.1% to 8% (KSh 1,176), margin 9.4%" in plain words. */
export function describeChange(what: string, before: unknown, after: unknown): string {
  return `${WHAT_LABEL[what] ?? what}: ${side(what, before)} to ${side(what, after)}`;
}
