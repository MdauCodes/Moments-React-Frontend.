// Number logic for the "Sales and revenue" page. Pure functions only (no imports), so node:test can run
// them. Rules: ANALYTICS-PLAN.md. Dates are Nairobi dates "YYYY-MM-DD", months "YYYY-MM".

const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000;

export type PeriodPreset = "last30" | "last3m" | "last12m" | "thisYear" | "custom";
export type Bucket = "day" | "week" | "month";

export const PERIOD_PRESETS: { value: PeriodPreset; label: string }[] = [
  { value: "last30", label: "Last 30 days" },
  { value: "last3m", label: "Last 3 months" },
  { value: "last12m", label: "Last 12 months" },
  { value: "thisYear", label: "This year" },
  { value: "custom", label: "Two dates" },
];

export interface Period {
  preset: PeriodPreset;
  from: string; // YYYY-MM-DD, inclusive
  to: string; // YYYY-MM-DD, inclusive
}

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Today's date in Nairobi, from a time in milliseconds. */
export function nairobiToday(nowMs: number): string {
  return iso(new Date(nowMs + NAIROBI_OFFSET_MS));
}

function parseIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(s: string, days: number): string {
  const d = parseIso(s);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

/** First day of the month, `back` months before the month of `s`. */
function monthStartBack(s: string, back: number): string {
  const d = parseIso(s);
  return iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1)));
}

/** The dates for a preset. "Last 30 days" is today and the 29 days before it. Last 3 months and Last 12 months
 *  start on the first of the month, so the period is whole months plus the month so far. */
export function periodFor(preset: Exclude<PeriodPreset, "custom">, nowMs: number): Period {
  const today = nairobiToday(nowMs);
  switch (preset) {
    case "last30":
      return { preset, from: addDays(today, -29), to: today };
    case "last3m":
      return { preset, from: monthStartBack(today, 2), to: today };
    case "last12m":
      return { preset, from: monthStartBack(today, 11), to: today };
    case "thisYear":
      return { preset, from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

/** Two typed dates. Swapped if the wrong way round; null if either is not a real date. */
export function customPeriod(from: string, to: string): Period | null {
  const ok = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && iso(parseIso(s)) === s;
  if (!ok(from) || !ok(to)) return null;
  return from <= to ? { preset: "custom", from, to } : { preset: "custom", from: to, to: from };
}

export function daysInPeriod(p: { from: string; to: string }): number {
  return Math.round((parseIso(p.to).getTime() - parseIso(p.from).getTime()) / 86_400_000) + 1;
}

/** The API refuses more than three years for the trend. */
export function periodTooLong(p: { from: string; to: string }): boolean {
  return daysInPeriod(p) > 366 * 3;
}

/** A sensible first choice for the By switch: days for a month or less, weeks up to a year, then months. */
export function defaultBucket(p: { from: string; to: string }): Bucket {
  const n = daysInPeriod(p);
  return n <= 45 ? "day" : n <= 200 ? "week" : "month";
}

export const monthOf = (date: string) => date.slice(0, 7);

/** The months a period touches, as the revenue call wants them. */
export function monthRange(p: { from: string; to: string }): { from: string; to: string } {
  return { from: monthOf(p.from), to: monthOf(p.to) };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Label for one point on a trend chart. */
export function bucketLabel(start: string, by: Bucket): string {
  const [y, m, d] = start.split("-").map(Number);
  if (by === "month") return `${MONTHS[m - 1]} ${y}`;
  if (by === "week") return `Week of ${d} ${MONTHS[m - 1]}`;
  return `${d} ${MONTHS[m - 1]}`;
}

export function formatKesWhole(n: number | null | undefined): string {
  const v = Math.round(Number(n ?? 0));
  const s = Math.abs(v).toLocaleString("en-KE", { maximumFractionDigits: 0 });
  return v < 0 ? `KES -${s}` : `KES ${s}`;
}

export function formatCount(n: number | null | undefined): string {
  return Math.round(Number(n ?? 0)).toLocaleString("en-KE");
}

/** Value per order is only shown when there is at least one order. */
export function valuePerOrderText(v: number | null | undefined, orders: number): string {
  return orders > 0 && v != null ? formatKesWhole(v) : "No orders yet";
}

export interface Change {
  direction: "up" | "down" | "same" | "none";
  percent: number | null;
  text: string;
}

/** Change against the period before. No comparison when the earlier figure is nothing. */
export function changeVsPrevious(current: number | null, previous: number | null): Change {
  if (current == null || previous == null || previous === 0) {
    return { direction: "none", percent: null, text: "Nothing to compare with in the period before" };
  }
  const percent = Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
  if (percent === 0) return { direction: "same", percent: 0, text: "No change from the period before" };
  const word = percent > 0 ? "up" : "down";
  return {
    direction: percent > 0 ? "up" : "down",
    percent,
    text: `${Math.abs(percent).toLocaleString("en-KE", { maximumFractionDigits: 1 })}% ${word} on the period before`,
  };
}

// ---------- CSV ----------

function csvCell(v: unknown): string {
  if (v == null) return "";
  let s = String(v);
  // A cell that starts like a formula would run in a spreadsheet, so it is made plain text.
  if (typeof v === "string" && /^[=+@\t\r-]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export interface TrendPoint { start: string; value: number; orders: number; valuePerOrder: number | null }

export function trendCsv(points: TrendPoint[], by: Bucket): string {
  return toCsv(
    ["Period", "Starts", "Value (KES)", "Number of orders", "Value per order (KES)"],
    points.map((p) => [bucketLabel(p.start, by), p.start, p.value, p.orders, p.orders > 0 ? p.valuePerOrder : ""]),
  );
}

// ---------- Revenue: what is shown for each month ----------

export interface MissingCostProduct { productId: string | null; name: string; units: number }
export interface RevenueMonth {
  month: string;
  revenue: number;
  orders: number;
  costOfGoods: number;
  costOfGoodsComplete: boolean;
  missingCostProducts: MissingCostProduct[];
  costs: number;
  costsEntered: boolean;
  left: number;
}

export const NO_COSTS_YET = "No costs entered yet";
export const NOT_KNOWN = "Not known";

/** Cost of goods: a number only when every product sold has a cost price. */
export function costOfGoodsText(m: RevenueMonth): string {
  return m.costOfGoodsComplete ? formatKesWhole(m.costOfGoods) : NOT_KNOWN;
}

export function costsText(m: RevenueMonth): string {
  return m.costsEntered ? formatKesWhole(m.costs) : NO_COSTS_YET;
}

/** What is left. Never a figure when costs were not entered (it would be read as profit) or when some cost of
 *  goods is not known (the figure would be too high). */
export function leftText(m: RevenueMonth): string {
  if (!m.costsEntered) return NO_COSTS_YET;
  if (!m.costOfGoodsComplete) return NOT_KNOWN;
  return formatKesWhole(m.left);
}

export function leftIsKnown(m: RevenueMonth): boolean {
  return m.costsEntered && m.costOfGoodsComplete;
}

export interface RevenueRow {
  month: string;
  label: string;
  revenue: string;
  costOfGoods: string;
  costs: string;
  left: string;
  /** What is left so far this calendar year, or "Not known" once any month of that year is not known. */
  runningLeft: string;
}

export function revenueRows(months: RevenueMonth[]): RevenueRow[] {
  const sorted = [...months].sort((a, b) => a.month.localeCompare(b.month));
  let year = "";
  let sum = 0;
  let known = true;
  return sorted.map((m) => {
    if (m.month.slice(0, 4) !== year) {
      year = m.month.slice(0, 4);
      sum = 0;
      known = true;
    }
    if (leftIsKnown(m)) sum += m.left;
    else known = false;
    return {
      month: m.month,
      label: monthLabel(m.month),
      revenue: formatKesWhole(m.revenue),
      costOfGoods: costOfGoodsText(m),
      costs: costsText(m),
      left: leftText(m),
      runningLeft: known ? formatKesWhole(sum) : NOT_KNOWN,
    };
  });
}

/** Chart points: unknown figures are gaps (null), never zero. */
export function revenueChartData(months: RevenueMonth[]) {
  return [...months]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      label: monthLabel(m.month),
      revenue: m.revenue,
      costOfGoods: m.costOfGoodsComplete ? m.costOfGoods : null,
      costs: m.costsEntered ? m.costs : null,
      left: leftIsKnown(m) ? m.left : null,
      leftText: leftText(m),
      costOfGoodsText: costOfGoodsText(m),
      costsText: costsText(m),
    }));
}

export function revenueCsv(months: RevenueMonth[]): string {
  return toCsv(
    ["Month", "Revenue (KES)", "Cost of goods (KES)", "Costs (KES)", "What is left (KES)", "Left so far this year (KES)"],
    revenueRows(months).map((r, i) => {
      const m = [...months].sort((a, b) => a.month.localeCompare(b.month))[i];
      const run = r.runningLeft === NOT_KNOWN ? NOT_KNOWN : r.runningLeft.replace("KES ", "").replace(/,/g, "");
      return [
        r.month,
        m.revenue,
        m.costOfGoodsComplete ? m.costOfGoods : NOT_KNOWN,
        m.costsEntered ? m.costs : NO_COSTS_YET,
        leftIsKnown(m) ? m.left : r.left,
        run,
      ];
    }),
  );
}

/** "Cost price missing for 4 products sold this month". */
export function missingCostSentence(m: RevenueMonth, thisMonth: string): string | null {
  const n = m.missingCostProducts.length;
  if (n === 0) return null;
  const where = m.month === thisMonth ? "this month" : `in ${monthLabel(m.month)}`;
  return `Cost price missing for ${n} ${n === 1 ? "product" : "products"} sold ${where}`;
}

// ---------- Stock ----------

export interface StockItem {
  productId: string | null;
  name: string;
  slug?: string;
  stockCount: number;
  stockStatus?: string | null;
  lowStockThreshold: number | null;
  unitsSold30d: number;
  perWeek: number;
  weeksLeft: number | null;
}

export type StockFilter = "all" | "low" | "out";

export const isMadeToOrder = (s: StockItem) => s.stockStatus === "MADE_TO_ORDER";
// The store's stockStatus decides, so the filters agree with the tiles; counts are the fallback.
export const isOutOfStock = (s: StockItem) =>
  isMadeToOrder(s) ? false : s.stockStatus === "OUT_OF_STOCK" || (!s.stockStatus && s.stockCount <= 0);
export const isLowOnStock = (s: StockItem) => {
  if (isMadeToOrder(s) || isOutOfStock(s)) return false;
  if (s.stockStatus === "LOW_STOCK") return true;
  return !s.stockStatus && s.stockCount > 0 && s.lowStockThreshold != null && s.stockCount <= s.lowStockThreshold;
};

export function filterStock(items: StockItem[], f: StockFilter): StockItem[] {
  const list = f === "low" ? items.filter(isLowOnStock) : f === "out" ? items.filter(isOutOfStock) : items;
  // Shortest time left first; products that are not selling go last.
  return [...list].sort((a, b) => {
    const aw = a.weeksLeft, bw = b.weeksLeft;
    if (aw == null && bw == null) return a.name.localeCompare(b.name);
    if (aw == null) return 1;
    if (bw == null) return -1;
    return aw - bw || a.name.localeCompare(b.name);
  });
}

export function weeksLeftText(s: StockItem): string {
  if (isMadeToOrder(s)) return "Made to order";
  if (s.perWeek <= 0 || s.weeksLeft == null) return "Not selling";
  return s.weeksLeft.toLocaleString("en-KE", { maximumFractionDigits: 1 });
}

export function perWeekText(s: StockItem): string {
  return s.perWeek.toLocaleString("en-KE", { maximumFractionDigits: 1 });
}

// ---------- Delivery ----------

export type DeliveryMode = "PICKUP" | "MANUAL_DELIVERY" | "TUMABODA_DELIVERY";
export const DELIVERY_MODES: DeliveryMode[] = ["PICKUP", "MANUAL_DELIVERY", "TUMABODA_DELIVERY"];
export const DELIVERY_MODE_LABEL: Record<DeliveryMode, string> = {
  PICKUP: "Pickup",
  MANUAL_DELIVERY: "Delivery by Moments",
  TUMABODA_DELIVERY: "TumaBoda",
};

export function percentText(n: number): string {
  return `${n.toLocaleString("en-KE", { maximumFractionDigits: 1 })}%`;
}

// ---------- Costs form ----------

export interface CostDraft { month: string; categoryId: string; amount: string; note: string }

/** What is wrong with a cost form, in plain words; null when it can be saved. */
export function costDraftProblem(d: CostDraft): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month)) return "Pick the month this cost belongs to.";
  if (!d.categoryId) return "Pick a category.";
  const amount = Number(d.amount.replace(/,/g, ""));
  if (!d.amount.trim() || !Number.isFinite(amount) || amount <= 0) return "Type an amount in KES, above zero.";
  if (amount > 100_000_000) return "That amount is too large. The most is KES 100,000,000.";
  if (d.note.length > 500) return "The note is too long. Keep it under 500 characters.";
  return null;
}

/** What to tell someone when saving a cost failed: the store's own words for a refusal, a connection message otherwise. */
export function saveFailureText(status: number | undefined, message: string | undefined): string {
  if (status != null && status >= 400 && status < 500 && status !== 401 && message) return `The cost was not saved. ${message}`;
  return "Could not save. What you typed is still here. Check your connection and try again.";
}

export function costDraftBody(d: CostDraft) {
  return {
    month: d.month,
    categoryId: d.categoryId,
    amount: Number(d.amount.replace(/,/g, "")),
    note: d.note.trim(),
  };
}
