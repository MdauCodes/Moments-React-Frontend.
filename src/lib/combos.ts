import { isChristmasSeason } from "@/lib/season";
import { ksh } from "@/lib/comboSaving";
import { individualUnitLabel, unitCount } from "@/lib/uomLabel";
import type { ComboLook } from "@/lib/comboLook";
import type { AdminCombo, ComboVisibility, ProductStock, SlotStock, TryAnswer, VisibilityState } from "@/services/adminComboApi";

// Combos: shapes the store sends, and small pure helpers. The browser never works out a price:
// every money figure shown comes from the server's answer. These helpers only group, filter,
// swap a line and read an answer.

export type ComboSize = "SMALL" | "MEDIUM" | "BIG";
export const COMBO_SIZES: readonly ComboSize[] = ["SMALL", "MEDIUM", "BIG"];
export const SIZE_LABEL: Record<ComboSize, string> = { SMALL: "Small", MEDIUM: "Medium", BIG: "Big" };

export interface ComboCard {
  id: string;
  slug: string;
  name: string;
  kind: string | null;
  size: ComboSize;
  pictureUrl: string | null;
  /** Left out by the server when a pack in the combo is no longer sold. */
  startingNormalTotal?: number;
  price?: number;
  saving?: number;
  percent?: number;
  version: number;
  inStock: boolean;
  unavailableReason?: "PACK_NO_LONGER_SOLD" | "OUT_OF_STOCK" | string | null;
  unavailableMessage?: string | null;
  /** Banner words (store V87). All optional: an older store leaves them out and the banner falls back. */
  headline?: string | null;
  tagline?: string | null;
  badgeText?: string | null;
  bannerStyle?: BannerStyle | string | null;
  /** The full banner look (store V87, JSON). Missing on an older store: the banner falls back to bannerStyle. */
  bannerLook?: ComboLook | string | null;
  /** The button's words, at most 24; empty means "Get this combo". */
  buttonText?: string | null;
  /** Every slot, so the list shows without opening the combo. */
  itemsPreview?: ComboItemPreview[] | null;
  /** When the offer ends, if the store sends it. */
  endsAt?: string | null;
  /** Names of products nothing can fill now: the combo goes without them (never a stock number). */
  leftOut?: string[] | null;
  /** Lowest value rules (store V89). All optional: an older store leaves them out and the combo stays as it is. */
  editable?: boolean;
  /** KES: the combo may be changed while its value stays at or above this. */
  lowestValue?: number | null;
  /** KES shown as "From KES x": the lowest value when editable, else the normal starting value. */
  fromValue?: number | null;
  /** Words to search by (a card may carry them). */
  description?: string | null;
  /** When the combo went live (ISO instant), from the store. Missing or null: no "New" badge. */
  newSince?: string | null;
  /** The brands a customer can swap between ("Tech", "Pan"), most used first (store, 11 Dec 2026). */
  swapBrands?: string[] | null;
  /** How many products have a swap a customer can pick now. */
  swapSlots?: number | null;
}

/** A combo counts as new for this many days after it went live. */
export const NEW_COMBO_DAYS = 14;

/** True only when newSince is set, valid, not in the future, and within NEW_COMBO_DAYS of now. */
export function isNewCombo(newSince: string | null | undefined, now: Date | number = Date.now()): boolean {
  if (!newSince) return false;
  const t = new Date(newSince).getTime();
  if (Number.isNaN(t)) return false;
  const age = (typeof now === "number" ? now : now.getTime()) - t;
  return age >= 0 && age <= NEW_COMBO_DAYS * 86_400_000;
}

export interface ComboItemPreview {
  name: string;
  packName: string | null;
  quantity: number;
  replacementCount: number;
  /** Optional, added by the store: older answers leave them out and the banner copes. */
  productId?: string | null;
  productSlug?: string | null;
  imageUrl?: string | null;
  unitPrice?: number | null;
  lineTotal?: number | null;
  inStock?: boolean | null;
  /** Set when this product stands in for another that is out right now. */
  autoSwappedFrom?: string | null;
  brand?: string | null;
  /** Units in one pack (a carton of 250 is 250). Optional: when missing it is read from the pack name. */
  packQuantity?: number | null;
  /** The product's raw unit name ("PKT", "PCS", "KGS"), or null. Optional: an older store leaves it out and the wording stays "pieces". */
  unit?: string | null;
}

export interface ComboSwap {
  productId: string;
  productName: string;
  imageUrl: string | null;
  packQuantity: number | null;
  packName: string | null;
  unitPrice: number;
  inStock: boolean;
  getsDiscount: boolean;
  match: string | null;
  position: number | null;
  comboTotalToPay: number | null;
  /** "Pan", or null. */
  brand?: string | null;
  /** How many of this pack keep the slot's own amount, and what that costs at normal prices. */
  quantity?: number | null;
  lineTotal?: number | null;
  /** STAFF (picked by hand) or BRAND (a confirmed brand match). */
  source?: string | null;
  /** The product's raw unit name ("PKT", "PCS"), or null. */
  unit?: string | null;
}

export interface ComboItemView {
  /** The slot. */
  comboItemId: string;
  productId: string;
  productName: string;
  imageUrl: string | null;
  packQuantity: number | null;
  packName: string | null;
  quantity: number;
  /** Left out when packSold is false. */
  unitPrice?: number;
  lineTotal?: number;
  /** False when no live pack of that size exists any more: shown, but the combo cannot be bought. */
  packSold: boolean;
  inStock: boolean;
  needsSwap: boolean;
  inStockReplacements: ComboSwap[];
  /** Set when this product stands in for another that is out right now. */
  autoSwappedFrom?: string | null;
  /** Editable combos: this item's primary product and its replacements, the only products a customer may add. */
  choices?: ComboChoice[];
  /** The least of this line a customer may take (the combo's own amount on a Fixed combo; 1 on an editable one). */
  minQuantity?: number | null;
  brand?: string | null;
  /** The product's raw unit name ("PKT", "PCS"), or null. */
  unit?: string | null;
}

/** One product a customer may use in an editable combo, as listed by the combo item it belongs to. Never a stock number. */
export interface ComboChoice {
  productId: string;
  packQuantity: number;
  name: string;
  unitPrice: number;
  pictureUrl: string | null;
  sellable: boolean;
  brand?: string | null;
  /** How many of this pack keep the item's own amount. */
  quantity?: number | null;
  /** PRIMARY, STAFF or BRAND. */
  source?: string | null;
  /** The product's raw unit name ("PKT", "PCS"), or null. */
  unit?: string | null;
}

export interface ComboFaq { question: string; answer: string }

/** The kind of business, as the combo page gets it. whoFor and faqs arrive once the store has them. */
export interface ComboKindInfo { name: string; slug: string; whoFor?: string | null; faqs?: ComboFaq[] | null }

export interface ComboDetail {
  combo: ComboCard;
  kind?: ComboKindInfo | null;
  description: string | null;
  startsAt: string | null;
  endsAt: string | null;
  items: ComboItemView[];
  rules: string[];
  leftOut?: string[] | null;
}

export interface ComboLineResult {
  comboItemId: string | null;
  productId: string;
  packQuantity: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  share: number;
  paidTotal: number;
  noDiscountReason: string | null;
}

/** The server's price answer (ComboPriceResult). */
export interface ComboPriceResult {
  mode: string;
  normalTotal: number;
  startingTotal: number;
  percent: number;
  cappedByLimit: boolean;
  discount: number;
  totalToPay: number;
  saving: number;
  lines: ComboLineResult[];
  sellable: boolean;
  unavailableProducts: string[];
}

/** One line of the price answer's own `lines` (top level, same order as result.lines). moreAllowed false: one more pack would go past stock. */
export interface PriceLineAnswer {
  comboItemId: string | null;
  productId: string;
  packQuantity: number | null;
  moreAllowed: boolean;
}

/** The whole price answer. The lowest value fields sit at the top level, beside `result`. All optional: an older store leaves them out. */
export interface ComboPriceResponse {
  comboVersion: number;
  result: ComboPriceResult;
  lowestValue?: number | null;
  belowLowest?: boolean;
  /** Whole shillings, rounded up; 0 when not below. */
  amountToAdd?: number | null;
  canBuy?: boolean;
  /** Plain words from the store for why canBuy is false (stock), never a number. */
  reason?: string | null;
  lines?: PriceLineAnswer[];
}

/** One line per slot, never merged. comboItemId is required for the Fixed combos staff can make now. */
export interface LineInput {
  comboItemId?: string | null;
  productId: string;
  packQuantity: number;
  quantity: number;
}

/** Money figures that go on screen for one combo: all straight from the server. */
export interface ComboFigures {
  normalTotal: number;
  percent: number;
  saving: number;
  total: number;
}

export function figuresFromCard(c: Pick<ComboCard, "startingNormalTotal" | "percent" | "saving" | "price">): ComboFigures | null {
  if (c.price == null) return null;
  return { normalTotal: c.startingNormalTotal ?? 0, percent: c.percent ?? 0, saving: c.saving ?? 0, total: c.price };
}

/** Why a card cannot be bought, in words for the customer; null when it can. */
export function cardUnavailableText(c: Pick<ComboCard, "unavailableReason" | "unavailableMessage" | "inStock">): string | null {
  if (c.unavailableMessage) return c.unavailableMessage;
  if (c.unavailableReason === "PACK_NO_LONGER_SOLD") return "A pack in this combo is no longer sold.";
  if (c.unavailableReason === "OUT_OF_STOCK" || !c.inStock) return "Out of stock right now.";
  return null;
}

export function figuresFromResult(r: Pick<ComboPriceResult, "normalTotal" | "percent" | "saving" | "totalToPay">): ComboFigures {
  return { normalTotal: r.normalTotal, percent: r.percent, saving: r.saving, total: r.totalToPay };
}

/** Same lines with slot `index` changed to the replacement. The slot (comboItemId) never changes; the quantity stays unless `to.quantity` is given. */
export function swapLine(
  lines: LineInput[],
  index: number,
  to: { productId: string; packQuantity: number | null; quantity?: number },
): LineInput[] {
  if (index < 0 || index >= lines.length) return lines;
  return lines.map((l, i) =>
    i === index ? { comboItemId: l.comboItemId ?? null, productId: to.productId, packQuantity: to.packQuantity ?? 1, quantity: to.quantity ?? l.quantity } : l,
  );
}

/** Same product in the same pack size (no pack = 1, a single unit). */
export function sameLine(
  a: { productId: string; packQuantity?: number | null },
  b: { productId: string; packQuantity?: number | null },
): boolean {
  return a.productId === b.productId && (a.packQuantity ?? 1) === (b.packQuantity ?? 1);
}

export const OTHER_KIND = "Other";

export interface KindGroup {
  kind: string;
  cards: ComboCard[];
}

export function filterBySize(cards: ComboCard[], size: ComboSize | "ALL"): ComboCard[] {
  return size === "ALL" ? cards : cards.filter((c) => c.size === size);
}

/** True for a Christmas kind of business while it is the Christmas season. */
export function xmasKindNow(kind: string | null | undefined, now: Date = new Date()): boolean {
  return !!kind && /christmas|x-?mas|festive/i.test(kind) && isChristmasSeason(now);
}

/** Kinds of business: Christmas first in season, then alphabetical ("Other" last); inside a kind: small, medium, big, then name. */
export function groupByKind(cards: ComboCard[]): KindGroup[] {
  const byKind = new Map<string, ComboCard[]>();
  for (const c of cards) {
    const k = c.kind && c.kind.trim() ? c.kind.trim() : OTHER_KIND;
    const list = byKind.get(k);
    if (list) list.push(c);
    else byKind.set(k, [c]);
  }
  const sizeRank = (s: ComboSize) => COMBO_SIZES.indexOf(s);
  return [...byKind.entries()]
    .map(([kind, list]) => ({
      kind,
      cards: [...list].sort((a, b) => sizeRank(a.size) - sizeRank(b.size) || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => {
      // Christmas kinds first in season (owner, 12 Dec 2026)
      const xa = xmasKindNow(a.kind), xb = xmasKindNow(b.kind);
      if (xa !== xb) return xa ? -1 : 1;
      if (a.kind === OTHER_KIND) return 1;
      if (b.kind === OTHER_KIND) return -1;
      return a.kind.localeCompare(b.kind);
    });
}

/** True when the link asks to put the combo straight into the cart (?add=1, from message links). */
export function wantsAutoAdd(search: string): boolean {
  const v = new URLSearchParams(search).get("add");
  return v === "1" || v === "true";
}

export interface ComboPriceConflict {
  code: "COMBO_PRICE_CHANGED";
  message: string;
  /** What the server now says the combos cost. */
  comboTotal: number;
  /** What the browser had shown. */
  comboTotalShown: number | null;
  groups: Array<{ groupId: string; name: string; result: ComboPriceResult | null }>;
}

/** Reads the body of a checkout 409; null when it is not the combo price change. */
export function parseComboPriceConflict(status: number, body: unknown): ComboPriceConflict | null {
  if (status !== 409 || !body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.code !== "COMBO_PRICE_CHANGED") return null;
  const groups = Array.isArray(b.groups) ? (b.groups as Array<Record<string, unknown>>) : [];
  return {
    code: "COMBO_PRICE_CHANGED",
    message: typeof b.message === "string" ? b.message : "The price of your combos is different now.",
    comboTotal: Number(b.comboTotal ?? 0),
    comboTotalShown: b.comboTotalShown == null ? null : Number(b.comboTotalShown),
    groups: groups.map((g) => ({
      groupId: String(g.groupId ?? ""),
      name: String(g.name ?? "Combo"),
      result: (g.result as ComboPriceResult | undefined) ?? null,
    })),
  };
}

// The combo total the customer last saw in the cart. Checkout reads it before it re-reads the cart, so a price
// that changed in between is sent back as comboTotalShown and the store asks the customer to agree first.
const COMBO_TOTAL_SEEN_KEY = "mpk_combo_total_seen";

export function rememberComboTotalSeen(total: number | null): void {
  try {
    if (total == null || !Number.isFinite(total)) window.localStorage.removeItem(COMBO_TOTAL_SEEN_KEY);
    else window.localStorage.setItem(COMBO_TOTAL_SEEN_KEY, String(total));
  } catch {
    /* storage blocked or no window */
  }
}

export function readComboTotalSeen(): number | null {
  try {
    const v = window.localStorage.getItem(COMBO_TOTAL_SEEN_KEY);
    const n = v == null ? NaN : Number(v);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** Thrown by checkout when the server's combo total differs from the one shown. Nothing was charged. */
export class ComboPriceChangedError extends Error {
  conflict: ComboPriceConflict;
  constructor(conflict: ComboPriceConflict) {
    super(conflict.message);
    this.name = "ComboPriceChangedError";
    this.conflict = conflict;
  }
}

export function fmtKes(n: number | null | undefined): string {
  return new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(Number(n ?? 0));
}

export function fmtPercent(p: number | null | undefined): string {
  const n = Number(p ?? 0);
  return `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
}

// ---------------------------------------------------------------- staff editor helpers

/** The store's noDiscountReason code in plain words. */
export function noDiscountText(reason: string | null | undefined): string | null {
  if (!reason) return null;
  if (reason === "ON_OWN_DISCOUNT") return "it is already on its own discount.";
  if (reason === "NEVER_DISCOUNTED_ALL_COMBOS" || reason === "NEVER_DISCOUNTED_THIS_COMBO") return "this product never gets a combo discount.";
  return "this product gets no combo discount.";
}

export const MAX_REPLACEMENTS = 5;

/** "Pack of 50", "Carton (of 100)" or "single unit": the size is added only when the pack's name does not already say it. */
const PACK_WORDS = ["carton", "bale", "packet", "pack", "box", "bundle", "roll", "case", "tray", "sleeve", "bag"];

/** How many units come in one pack: the given number, else the number in a name like "Carton of 250". */
export function unitsPerPack(packName: string | null | undefined, packQuantity?: number | null): number {
  if (packQuantity != null && packQuantity > 1) return packQuantity;
  const m = (packName ?? "").match(/\bof\s+(\d[\d,]*)\b/i) ?? (packName ?? "").match(/\b(\d[\d,]*)\b/);
  const n = m ? Number(m[1].replace(/,/g, "")) : 1;
  return Number.isFinite(n) && n > 1 ? n : 1;
}

function plural(word: string, n: number): string {
  if (n === 1) return word;
  return /(x|s|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
}

/** "60 packets", "1 kg", "20 pieces": the shop's own unit rule (uomLabel); no unit sent means "pieces", as before. */
const units = (n: number, unit?: string | null) => unitCount(n, unit);

/** What one price is for when there is no pack: "each" for pieces (or no unit), "a packet" / "a kg" otherwise. */
const singlePer = (unit?: string | null): string => {
  const word = individualUnitLabel(unit);
  return word === "piece" ? "each" : `a ${word}`;
};

/**
 * The amount of one combo line in plain words: "60 pieces", or for packs "3 cartons" with "750 pieces inside".
 * `quantity` is how many packs (or single units) the line holds. `per` says what one price is for: "each" or "a carton".
 */
export function amountText(quantity: number, packName: string | null | undefined, packQuantity?: number | null, unit?: string | null): { main: string; inside: string | null; per: string } {
  const per = unitsPerPack(packName, packQuantity);
  const name = (packName ?? "").trim();
  if (per <= 1 && !name) return { main: units(quantity, unit), inside: null, per: singlePer(unit) };
  const first = name.split(/\s+/)[0]?.toLowerCase() ?? "";
  const word = PACK_WORDS.find((w) => first === w || first === `${w}s` || first === `${w}es`) ?? "pack";
  return { main: `${quantity.toLocaleString("en-KE")} ${plural(word, quantity)}`, inside: per > 1 ? `${units(quantity * per, unit)} inside` : null, per: `a ${word}` };
}

/** One pack in plain words for customers: "Carton of 40 pieces" (a single unit is "Single piece"). */
export function packOfText(packName: string | null | undefined, packQuantity?: number | null, unit?: string | null): string {
  const per = unitsPerPack(packName, packQuantity);
  if (per <= 1) return `Single ${individualUnitLabel(unit)}`;
  const word = amountText(1, packName || "pack", per).main.replace(/^1 /, "");
  return `${word[0].toUpperCase()}${word.slice(1)} of ${units(per, unit)}`;
}

/** One line of amountText: "60 pieces" or "3 cartons, 750 pieces inside". */
export function amountLine(quantity: number, packName: string | null | undefined, packQuantity?: number | null, unit?: string | null): string {
  const a = amountText(quantity, packName, packQuantity, unit);
  return a.inside ? `${a.main}, ${a.inside}` : a.main;
}

/** A cart line's pack name for customers: "Carton of 20 packets" once the store sends the unit, else the name as it came. */
export function cartPackName(name: string | null | undefined, packQuantity: number | null | undefined, unit?: string | null): string {
  const raw = (name ?? "").trim();
  if (!raw || !unit || unitsPerPack(raw, packQuantity) <= 1) return raw;
  // A name we have no word for ("Dozen", "Half carton") says more than "Pack of 12": keep it.
  const first = raw.split(/\s+/)[0].toLowerCase();
  if (!PACK_WORDS.some((w) => first === w || first === `${w}s` || first === `${w}es`)) return raw;
  return packOfText(raw, packQuantity, unit);
}

export function packLabel(packName: string | null | undefined, packQuantity: number | null | undefined): string {
  const q = packQuantity ?? 1;
  if (q <= 1) return "single unit";
  const name = (packName ?? "").trim();
  if (!name) return `pack of ${q}`;
  return new RegExp(`\\b${q}\\b`).test(name) ? name : `${name} (of ${q})`;
}

export interface PickedProduct {
  productId: string;
  productName: string;
  packQuantity: number;
  packName: string | null;
  /** Staff's choice: keep selling when it runs out. Default false (stop at what we have). */
  allowOversell?: boolean;
  /** Stock as the product search gave it, for the badge before the combo is saved. */
  stock?: StockInfo | null;
  /** The product's raw unit name ("PKT", "PCS"), or null. */
  unit?: string | null;
}

// ---------------------------------------------------------------- staff: stock and visibility

export type Tone = "ok" | "warn" | "bad" | "muted";
export interface StockInfo { stockStatus?: string | null; stockCount?: number | null; lowStockThreshold?: number | null }
export interface Badge { label: string; tone: Tone }

const STATUS_TONE: Record<string, Tone> = { IN_STOCK: "ok", LOW_STOCK: "warn", OUT_OF_STOCK: "bad", MADE_TO_ORDER: "muted" };

/** The same rule as the store: made to order; out of stock (or a count of 0); low (marked low, or at or under its threshold); in stock. */
export function stockBadge(s: StockInfo | null | undefined): Badge | null {
  if (!s || !s.stockStatus) return null;
  if (s.stockStatus === "MADE_TO_ORDER") return { label: "Made to order", tone: "muted" };
  const count = Math.max(0, s.stockCount ?? 0);
  if (s.stockStatus === "OUT_OF_STOCK" || count === 0) return { label: "Out of stock", tone: "bad" };
  if (s.stockStatus === "LOW_STOCK" || count <= (s.lowStockThreshold ?? 10)) return { label: `Low: ${count} left`, tone: "warn" };
  return { label: "In stock", tone: "ok" };
}

/** The badge for a product in the editor: the store's stock for that product and pack when it has it, else the search's. */
export function productBadge(p: PickedProduct, fromStore: ProductStock | null | undefined): Badge | null {
  if (fromStore && fromStore.productId === p.productId && (fromStore.packQuantity ?? 1) === (p.packQuantity ?? 1)) {
    return { label: fromStore.label, tone: STATUS_TONE[fromStore.stockStatus] ?? "muted" };
  }
  return stockBadge(p.stock);
}

/** The store's stock for a slot: by its id, else the slot whose primary is this product and pack. */
export function slotStockFor(slots: SlotStock[] | null | undefined, itemId: string | undefined, primary: PickedProduct): SlotStock | null {
  if (!slots) return null;
  return slots.find((s) => itemId && s.itemId === itemId)
    ?? slots.find((s) => s.primary.productId === primary.productId && s.primary.packQuantity === primary.packQuantity)
    ?? null;
}

export const VISIBILITY_CHIP: Record<VisibilityState, Badge> = {
  DRAFT: { label: "Draft", tone: "muted" },
  OFF: { label: "Off", tone: "muted" },
  SCHEDULED: { label: "Scheduled", tone: "warn" },
  LIVE: { label: "Live", tone: "ok" },
  LIVE_NOT_BUYABLE: { label: "Live, cannot be bought", tone: "bad" },
  ENDED: { label: "Ended", tone: "muted" },
};

/** The store's visibility, or (from an older store) a plain guess from the status alone. */
export function visibilityOf(c: Pick<AdminCombo, "status" | "startsAt" | "endsAt"> & { visibility?: ComboVisibility | null }): ComboVisibility {
  if (c.visibility) return c.visibility;
  const state: VisibilityState = c.status === "ON" ? "LIVE" : c.status === "OFF" ? "OFF" : "DRAFT";
  const sentence = state === "LIVE" ? "On" : state === "OFF" ? "Off: customers cannot see it" : "Draft: customers cannot see it yet";
  return { state, startsAt: c.startsAt, endsAt: c.endsAt, sentence, reasons: [] };
}

/** The words after Switch ON or OFF, from the combo the store sent back. */
export function statusChangeText(target: "ON" | "OFF", c: Pick<AdminCombo, "status" | "startsAt" | "endsAt"> & { visibility?: ComboVisibility | null }): string {
  const v = visibilityOf(c);
  if (target === "OFF") return `Switched off. ${v.sentence}.`;
  if (v.state === "LIVE") return `Switched on. ${v.sentence}.`;
  return `Switched on, but not live: ${v.sentence}.`;
}

/** The words when the store refuses ON. */
export function statusRefusedText(target: "ON" | "OFF", message: string): string {
  const m = message.trim().replace(/^This combo cannot be switched on:\s*/i, "");
  return target === "ON" ? `Not switched on: ${m}` : `Not switched off: ${m}`;
}

/** Why the tried contents cannot be sold, one per line: the try's own reasons, else the saved combo's, else a plain fallback. */
export function notSellableLines(answer: Pick<TryAnswer, "result" | "notSellable"> | null, combo: { stock?: { notBuyable: string[] } | null } | null): string[] {
  if (!answer || answer.result.sellable) return [];
  if (answer.notSellable && answer.notSellable.length > 0) return answer.notSellable;
  if (combo?.stock?.notBuyable && combo.stock.notBuyable.length > 0) return combo.stock.notBuyable;
  return ["A product in it is out of stock"];
}

/** Adds a replacement: at most 5 per product, never twice, never the product itself. */
export function addReplacement(primary: PickedProduct, list: PickedProduct[], add: PickedProduct): { list: PickedProduct[]; error?: string } {
  if (list.length >= MAX_REPLACEMENTS) return { list, error: `At most ${MAX_REPLACEMENTS} replacements for a product.` };
  if (sameLine(primary, add)) return { list, error: "That is the product itself." };
  if (list.some((r) => sameLine(r, add))) return { list, error: "Already in the list." };
  return { list: [...list, add] };
}

/** ISO instant to the value of a datetime-local input (browser's own time zone); "" for none. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** datetime-local value back to an ISO instant; null for none. */
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// ---------------------------------------------------------------- banners

export type BannerStyle = "BOLD" | "FRESH" | "WARM" | "DARK";
export const BANNER_STYLES: readonly BannerStyle[] = ["BOLD", "FRESH", "WARM", "DARK"];
export const BANNER_STYLE_LABEL: Record<BannerStyle, string> = { BOLD: "Bold (clay)", FRESH: "Fresh (green)", WARM: "Warm (kraft)", DARK: "Dark (ink)" };

/** Class names for one banner colour scheme. Text on each background keeps a readable contrast. */
export interface BannerTheme {
  style: BannerStyle;
  root: string;
  sub: string;
  badge: string;
  chip: string;
  cta: string;
  strike: string;
  panel: string;
  fadeFrom: string;
}

const THEMES: Record<BannerStyle, BannerTheme> = {
  BOLD: {
    style: "BOLD",
    root: "bg-[linear-gradient(135deg,oklch(0.5_0.17_35),oklch(0.42_0.15_30))] text-white",
    sub: "text-white/90",
    badge: "bg-[oklch(0.9_0.16_95)] text-[oklch(0.2_0.03_60)]",
    chip: "bg-white/15 text-white ring-1 ring-white/30",
    cta: "bg-white text-[oklch(0.42_0.15_30)] hover:bg-[oklch(0.96_0.03_85)]",
    strike: "text-white/75",
    panel: "bg-black/15",
    fadeFrom: "from-[oklch(0.42_0.15_30)]",
  },
  FRESH: {
    style: "FRESH",
    root: "bg-[linear-gradient(135deg,oklch(0.36_0.07_155),oklch(0.28_0.05_160))] text-[oklch(0.97_0.02_85)]",
    sub: "text-[oklch(0.97_0.02_85)]/90",
    badge: "bg-[oklch(0.88_0.17_125)] text-[oklch(0.22_0.05_155)]",
    chip: "bg-white/12 text-[oklch(0.97_0.02_85)] ring-1 ring-white/25",
    cta: "bg-[oklch(0.88_0.17_125)] text-[oklch(0.22_0.05_155)] hover:bg-[oklch(0.92_0.15_125)]",
    strike: "text-[oklch(0.97_0.02_85)]/75",
    panel: "bg-black/15",
    fadeFrom: "from-[oklch(0.28_0.05_160)]",
  },
  WARM: {
    style: "WARM",
    root: "bg-[linear-gradient(135deg,oklch(0.93_0.05_80),oklch(0.84_0.08_65))] text-[oklch(0.2_0.03_50)]",
    sub: "text-[oklch(0.3_0.04_50)]",
    badge: "bg-[oklch(0.5_0.17_35)] text-white",
    chip: "bg-white/60 text-[oklch(0.25_0.04_50)] ring-1 ring-[oklch(0.5_0.08_60)]/30",
    cta: "bg-[oklch(0.32_0.045_155)] text-[oklch(0.97_0.02_85)] hover:bg-[oklch(0.27_0.045_155)]",
    strike: "text-[oklch(0.38_0.04_50)]",
    panel: "bg-white/45",
    fadeFrom: "from-[oklch(0.86_0.075_68)]",
  },
  DARK: {
    style: "DARK",
    root: "bg-[linear-gradient(135deg,oklch(0.24_0.025_60),oklch(0.16_0.02_60))] text-[oklch(0.97_0.02_85)]",
    sub: "text-[oklch(0.97_0.02_85)]/85",
    badge: "bg-[oklch(0.68_0.17_40)] text-[oklch(0.15_0.02_60)]",
    chip: "bg-white/10 text-[oklch(0.97_0.02_85)] ring-1 ring-white/20",
    cta: "bg-[oklch(0.68_0.17_40)] text-[oklch(0.15_0.02_60)] hover:bg-[oklch(0.74_0.15_45)]",
    strike: "text-[oklch(0.97_0.02_85)]/70",
    panel: "bg-white/8",
    fadeFrom: "from-[oklch(0.17_0.02_60)]",
  },
};

/** The style the store sent, read loosely; anything missing or unknown is BOLD (the store's own start). */
export function bannerStyleOf(style: string | null | undefined): BannerStyle {
  const s = (style ?? "").trim().toUpperCase();
  return (BANNER_STYLES as readonly string[]).includes(s) ? (s as BannerStyle) : "BOLD";
}

export function bannerTheme(style: string | null | undefined): BannerTheme {
  return THEMES[bannerStyleOf(style)];
}

/** The big words on the banner: the headline, else the combo's name. */
export function bannerHeadline(c: Pick<ComboCard, "headline" | "name">): string {
  return c.headline && c.headline.trim() ? c.headline.trim() : c.name;
}

/** The saving badge: staff's own words, else "Save X%"; null when there is no offer to show. */
export function bannerBadge(c: Pick<ComboCard, "badgeText" | "percent">): string | null {
  if (c.badgeText && c.badgeText.trim()) return c.badgeText.trim();
  const p = Number(c.percent ?? 0);
  return p > 0 ? `Save ${fmtPercent(p)}` : null;
}

/** "1 swap", "3 swaps"; null for none. */
export function swapsText(count: number | null | undefined): string | null {
  const n = Number(count ?? 0);
  if (!(n > 0)) return null;
  return n === 1 ? "1 swap" : `${n} swaps`;
}

export interface InsideView<T> {
  /** Shown in full. */
  shown: T[];
  /** Shown faded under the full ones, a hint there is more. */
  faded: T[];
  /** Not shown at all until opened. */
  hiddenCount: number;
  /** True when opening shows more than is shown now (more items, or the swaps detail). */
  canExpand: boolean;
}

/**
 * What the "what is inside" list shows. Closed: the first items (3 when there are just 3, else 2), then up to two faded.
 * Open: everything.
 */
export function insideView<T>(items: readonly T[], expanded: boolean): InsideView<T> {
  const all = [...items];
  if (expanded) return { shown: all, faded: [], hiddenCount: 0, canExpand: all.length > 0 };
  const nShown = all.length <= 3 ? all.length : 2;
  const shown = all.slice(0, nShown);
  const faded = all.slice(nShown, nShown + 2);
  return { shown, faded, hiddenCount: Math.max(0, all.length - shown.length - faded.length), canExpand: all.length > 0 };
}

/** The preview list for the combo page, when the store's detail answer has no itemsPreview. */
/** How many replacements a customer can really pick: only the ones in stock. The one rule for every "N other choices" and "N swaps" text. */
export function pickableCount(swaps: ReadonlyArray<{ inStock: boolean }> | null | undefined): number {
  return (swaps ?? []).filter((r) => r.inStock).length;
}

export function previewFromItems(items: ReadonlyArray<Pick<ComboItemView, "productName" | "packName" | "quantity"> & Partial<Pick<ComboItemView, "inStockReplacements" | "imageUrl" | "unitPrice" | "lineTotal" | "productId">>>): ComboItemPreview[] {
  return items.map((i) => ({
    name: i.productName, packName: i.packName ?? null, quantity: i.quantity, replacementCount: pickableCount(i.inStockReplacements),
    productId: i.productId ?? null, imageUrl: i.imageUrl ?? null, unitPrice: i.unitPrice ?? null, lineTotal: i.lineTotal ?? null,
  }));
}

// ---------------------------------------------------------------- staff steps

export const BANNER_LIMITS = { headline: 60, tagline: 140, badgeText: 24, buttonText: 24 } as const;

export type ComboStepId = "basics" | "products" | "offer" | "look" | "check";
export const COMBO_STEPS: ReadonlyArray<{ id: ComboStepId; label: string; short: string }> = [
  { id: "basics", label: "Basics", short: "Basics" },
  { id: "products", label: "Products and replacements", short: "Products" },
  { id: "offer", label: "Offer and dates", short: "Offer" },
  { id: "look", label: "Look", short: "Look" },
  { id: "check", label: "Check and switch on", short: "Check" },
];

export type StepLabelMode = "full" | "short" | "numbers";

/**
 * How much of each step's name fits a bar `width` px wide with `count` steps, so the bar never needs a scrollbar:
 * whole names, short names, or only the numbers. A bar not measured yet (0) shows whole names.
 */
export function stepLabelMode(width: number, count: number = COMBO_STEPS.length): StepLabelMode {
  if (!(width > 0) || count <= 0) return "full";
  const each = width / count;
  if (each >= 190) return "full";
  if (each >= 92) return "short";
  return "numbers";
}

export interface StepInput {
  name: string;
  headline: string;
  tagline: string;
  badgeText: string;
  /** The button's words; optional so older callers still type check. */
  buttonText?: string;
  itemCount: number;
  percentOff: string | number;
  /** Null until the store has said (a combo not saved yet). */
  largestPercent: number | null;
  startsAt: string;
  endsAt: string;
  /** Customers may change the combo (needs a lowest value). Optional so older callers still type check. */
  editable?: boolean;
  minValue?: string | number;
}

/** What still stops a step, in words; empty when the step is complete. */
export function stepProblems(step: ComboStepId, f: StepInput): string[] {
  const out: string[] = [];
  if (step === "basics") {
    if (!f.name.trim()) out.push("Give the combo a name.");
    if (f.headline.length > BANNER_LIMITS.headline) out.push(`The headline is longer than ${BANNER_LIMITS.headline} letters.`);
    if (f.tagline.length > BANNER_LIMITS.tagline) out.push(`The selling line is longer than ${BANNER_LIMITS.tagline} letters.`);
    if (f.badgeText.length > BANNER_LIMITS.badgeText) out.push(`The badge is longer than ${BANNER_LIMITS.badgeText} letters.`);
    if ((f.buttonText ?? "").length > BANNER_LIMITS.buttonText) out.push(`The button words are longer than ${BANNER_LIMITS.buttonText} letters.`);
  } else if (step === "products") {
    if (f.itemCount < 2) out.push("A combo needs at least two products.");
  } else if (step === "offer") {
    const p = Number(f.percentOff);
    if (String(f.percentOff).trim() === "" || !Number.isFinite(p) || p <= 0) out.push("Set a percent off above 0.");
    else if (f.largestPercent != null && p > f.largestPercent) out.push(`The percent is above the largest allowed (${f.largestPercent}%).`);
    if (f.editable) {
      const m = Number(f.minValue);
      if (String(f.minValue ?? "").trim() === "" || !Number.isFinite(m) || m <= 0) out.push("Set a lowest combo value above 0.");
    }
    if (f.startsAt && f.endsAt && new Date(f.endsAt).getTime() <= new Date(f.startsAt).getTime()) out.push("The end must be after the start.");
  }
  return out;
}

/** The furthest step a new combo may open: the first step that still has problems (or the last). */
export function furthestStep(f: StepInput): number {
  for (let i = 0; i < COMBO_STEPS.length; i++) {
    if (stepProblems(COMBO_STEPS[i].id, f).length > 0) return i;
  }
  return COMBO_STEPS.length - 1;
}

/**
 * The words to show staff when the store refuses a picture (a 4xx other than sign-in or permission),
 * or null when it is not a refusal (then the usual error report is right). The store's own sentence is kept;
 * anything it passed on from Gemini after the first line or a "{" is cut, so staff never see raw JSON.
 */
export function pictureRefusalText(status: number | undefined, message: string): string | null {
  if (status == null || status < 400 || status >= 500 || status === 401 || status === 403) return null;
  let m = (message || "").split("\n")[0];
  const brace = m.indexOf("{");
  if (brace > 0) m = m.slice(0, brace);
  m = m.replace(/[\s:(]+$/, "").trim();
  if (m.length > 200) m = `${m.slice(0, 197)}…`;
  return m || "The store refused the picture.";
}

export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export const PICTURE_MAX_BYTES = 8 * 1024 * 1024;

/** Why a file cannot be uploaded as the combo picture; null when it can. */
export function pictureFileProblem(f: { type: string; size: number }): string | null {
  if (!(PICTURE_TYPES as readonly string[]).includes(f.type)) return "Use a PNG, JPEG or WebP picture.";
  if (f.size > PICTURE_MAX_BYTES) return "The picture is larger than 8 MB.";
  if (f.size <= 0) return "The file is empty.";
  return null;
}

// ---------------------------------------------------------------- new banner and list helpers

export interface PhotoTile {
  url: string | null;
  initial: string;
}

/** The combo's own picture when it has one; else a collage of its products' photos (1: full, 2: side by side, 3 or 4: grid, more: the first 4). */
export type ComboPictureSpec =
  | { kind: "picture"; url: string }
  | { kind: "collage"; layout: "full" | "pair" | "grid" | "empty"; tiles: PhotoTile[] };

export function pictureSpec(c: Pick<ComboCard, "pictureUrl">, items: ReadonlyArray<Pick<ComboItemPreview, "name" | "imageUrl">>): ComboPictureSpec {
  const own = c.pictureUrl && c.pictureUrl.trim();
  if (own) return { kind: "picture", url: own };
  const tiles = items.slice(0, 4).map((i) => ({ url: i.imageUrl && i.imageUrl.trim() ? i.imageUrl.trim() : null, initial: (i.name.trim()[0] ?? "?").toUpperCase() }));
  const layout = tiles.length === 0 ? "empty" : tiles.length === 1 ? "full" : tiles.length === 2 ? "pair" : "grid";
  return { kind: "collage", layout, tiles };
}

/** The banner decides phone or wide by its own width, so it also fits inside a preview frame. */
export const WIDE_BANNER_MIN_PX = 720;
export function layoutForWidth(width: number): "phone" | "wide" {
  return width >= WIDE_BANNER_MIN_PX ? "wide" : "phone";
}

export interface KindCount {
  kind: string;
  count: number;
}

export function kindCounts(cards: ComboCard[]): KindCount[] {
  return groupByKind(cards).map((g) => ({ kind: g.kind, count: g.cards.length }));
}

export function filterByKind(cards: ComboCard[], kind: string | "ALL"): ComboCard[] {
  return kind === "ALL" ? cards : groupByKind(cards).find((g) => g.kind === kind)?.cards ?? [];
}

/** "For Cafés": the line under a combo's picture; null when it has no kind. */
export function forKindText(kind: string | null | undefined): string | null {
  return kind && kind.trim() ? `For ${kind.trim()}` : null;
}

/** "Ends 24 Dec" or null. */
export function endsText(endsAt: string | null | undefined): string | null {
  if (!endsAt) return null;
  const d = new Date(endsAt);
  if (Number.isNaN(d.getTime())) return null;
  return `Ends ${d.toLocaleDateString("en-KE", { day: "numeric", month: "short" })}`;
}

/** The one line for products left out of a combo, or null when none. */
export function leftOutText(names: ReadonlyArray<string> | null | undefined): string | null {
  const list = (names ?? []).filter((n) => n && n.trim());
  return list.length > 0 ? `Left out for now: ${list.join(", ")}. The price already takes it off.` : null;
}

/** The short note for a product that stands in for another, or null. */
export function swappedNote(from: string | null | undefined): string | null {
  return from && from.trim() ? `In place of ${from.trim()}, which is out right now` : null;
}

/** Order lines in order, with the lines of one combo kept together under that combo (combo null = a normal line). */
export function groupOrderLines<T extends { orderComboId?: string | null; comboName?: string | null; comboPictureUrl?: string | null; comboImageUrls?: string[] | null }>(items: ReadonlyArray<T>):
  Array<{ key: string; combo: { name: string; pictureUrl: string | null; imageUrls: string[] } | null; lines: Array<{ item: T; index: number }> }> {
  const out: Array<{ key: string; combo: { name: string; pictureUrl: string | null; imageUrls: string[] } | null; lines: Array<{ item: T; index: number }> }> = [];
  const byCombo = new Map<string, (typeof out)[number]>();
  items.forEach((item, index) => {
    const id = item.orderComboId;
    if (!id) { out.push({ key: `line-${index}`, combo: null, lines: [{ item, index }] }); return; }
    let g = byCombo.get(id);
    if (!g) {
      g = { key: `combo-${id}`, combo: { name: item.comboName || "Combo", pictureUrl: item.comboPictureUrl ?? null, imageUrls: item.comboImageUrls ?? [] }, lines: [] };
      byCombo.set(id, g); out.push(g);
    }
    g.lines.push({ item, index });
  });
  return out;
}

/** One entry per distinct combo on an order, first-seen order (staff badge and CSV). */
export function orderCombos(items: ReadonlyArray<{ orderComboId?: string | null; comboName?: string | null }> | null | undefined): Array<{ orderComboId: string; name: string }> {
  const seen = new Set<string>();
  const out: Array<{ orderComboId: string; name: string }> = [];
  for (const item of items ?? []) {
    const id = item.orderComboId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ orderComboId: id, name: item.comboName || "Combo" });
  }
  return out;
}

// ---------------------------------------------------------------- editable combos (lowest value)

/** "KES 9,350", plain digits with commas. */
export function kesPlain(n: number | null | undefined): string {
  return `KES ${Math.round(Number(n ?? 0)).toLocaleString("en-US")}`;
}

/** The amount to add, rounded up to a whole shilling. */
export function wholeShillings(n: number | null | undefined): number {
  return Math.max(0, Math.ceil(Number(n ?? 0) - 1e-9));
}

/** "Add KES 650 more to keep your combo". */
export function addMoreText(amountToAdd: number | null | undefined): string {
  return `Add ${ksh(wholeShillings(amountToAdd))} more to keep your combo`;
}

/** The line a customer works on: one product and pack under the combo item whose list holds it. */
export interface EditLine extends LineInput {
  comboItemId: string;
  name: string;
  packName: string | null;
  unitPrice: number | null;
  imageUrl: string | null;
  /** The product's raw unit name, or null. */
  unit?: string | null;
}

export const lineKey = (l: { comboItemId?: string | null; productId: string; packQuantity?: number | null }) =>
  `${l.comboItemId ?? ""}|${l.productId}|${l.packQuantity ?? 1}`;

/** Same product, pack and combo item become one line (quantities add up). */
export function mergeLines<T extends LineInput>(lines: T[]): T[] {
  const out: T[] = [];
  for (const l of lines) {
    const at = out.findIndex((x) => lineKey(x) === lineKey(l));
    if (at >= 0) out[at] = { ...out[at], quantity: out[at].quantity + l.quantity };
    else out.push({ ...l });
  }
  return out;
}

export function toLineInputs(lines: ReadonlyArray<LineInput>): LineInput[] {
  // "" means no combo item (a shop product added to an editable combo): sent as null
  return lines.map((l) => ({ comboItemId: l.comboItemId || null, productId: l.productId, packQuantity: l.packQuantity ?? 1, quantity: l.quantity }));
}

/** A choice with the combo item it belongs to. */
export interface ItemChoice extends ComboChoice {
  comboItemId: string;
  /** True for the item's own primary product. */
  primary: boolean;
  /** The primary's starting quantity (used when it is added back). */
  startQuantity: number;
}

/** Every choice of every item. The primary is the item's own product; the rest are its replacements. Unsellable ones are not offered. */
export function choicesOf(items: ReadonlyArray<ComboItemView>): ItemChoice[] {
  const out: ItemChoice[] = [];
  for (const it of items) {
    for (const c of it.choices ?? []) {
      if (!c.sellable) continue;
      out.push({ ...c, packQuantity: c.packQuantity ?? 1, comboItemId: it.comboItemId, primary: c.productId === it.productId && (c.packQuantity ?? 1) === (it.packQuantity ?? 1), startQuantity: it.quantity });
    }
  }
  return out;
}

/** Choices not already in the lines. */
export function addableChoices(choices: ReadonlyArray<ItemChoice>, lines: ReadonlyArray<LineInput>): ItemChoice[] {
  const have = new Set(lines.map(lineKey));
  return choices.filter((c) => !have.has(lineKey(c)));
}

export interface QuickChip { choice: ItemChoice; quantity: number; price: number; text: string }

/** Up to 3 chips: removed products first, then other choices. Quantity is the packs needed to close the gap (at least 1). */
export function quickAddChips(addable: ReadonlyArray<ItemChoice>, removedKeys: ReadonlySet<string>, amountToAdd: number, max = 3): QuickChip[] {
  const gap = wholeShillings(amountToAdd);
  if (gap <= 0) return [];
  const ordered = [...addable.filter((c) => removedKeys.has(lineKey(c))), ...addable.filter((c) => !removedKeys.has(lineKey(c)))];
  return ordered.filter((c) => c.unitPrice > 0).slice(0, max).map((c) => {
    const quantity = Math.max(1, Math.ceil(gap / c.unitPrice));
    const price = quantity * c.unitPrice;
    return { choice: c, quantity, price, text: `+ ${c.name} x${quantity}, ${ksh(price)}` };
  });
}

/** Search a combo card by name, description and business kind (case and extra spaces ignored). */
export function matchesSearch(c: Pick<ComboCard, "name" | "kind" | "description" | "tagline" | "headline">, q: string): boolean {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = [c.name, c.kind, c.description, c.tagline, c.headline].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** The address of a combo for sharing. */
export function comboShareUrl(origin: string, slug: string): string {
  return `${origin.replace(/\/$/, "")}/combos/${encodeURIComponent(slug)}`;
}

export function whatsappShareUrl(name: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${name} ${url}`)}`;
}

/** The ?cart= id on a combo page (edit a combo already in the cart), or null. */
export function cartParam(search: string): string | null {
  const v = new URLSearchParams(search).get("cart");
  return v && v.trim() ? v.trim() : null;
}


/**
 * What came off an order, so lines + delivery - savings = total. The store's own combo figures are used when sent
 * (per line, or for the whole order); otherwise everything that came off is shown as one "Discount" (never guessed to be combo saving).
 */
export function orderSavings(
  order: { subtotal: number; shippingFee: number; total: number; discount?: number; comboSaving?: number; promoCode?: string | null },
  items: { orderComboId?: string | null; comboDiscount?: number | null }[],
): { comboSaving: number; other: number; otherLabel: string } {
  const hasCombo = items.some((i) => !!i.orderComboId);
  const off = Math.max(0, Math.round(((order.discount ?? order.subtotal + order.shippingFee - order.total) + Number.EPSILON) * 100) / 100);
  if (off <= 0) return { comboSaving: 0, other: 0, otherLabel: "Discount" };
  if (!hasCombo) return { comboSaving: 0, other: off, otherLabel: "Discount" };
  const perLine = items.filter((i) => i.orderComboId && i.comboDiscount != null);
  const known = order.comboSaving != null ? order.comboSaving : perLine.length > 0 ? perLine.reduce((a, i) => a + (i.comboDiscount ?? 0), 0) : null;
  if (known != null) {
    const combo = Math.min(off, Math.max(0, known));
    return { comboSaving: combo, other: Math.round((off - combo) * 100) / 100, otherLabel: "Other discount" };
  }
  // The store sent no combo figure: never guess it from the whole discount (points and promos would be counted as combo saving).
  return { comboSaving: 0, other: off, otherLabel: "Discount" };
}

/** The live combos that hold a product (matched by id, or by slug when the store sends it), at most three. */
export function combosWithProduct(cards: ReadonlyArray<ComboCard>, productId: string, productSlug?: string | null): ComboCard[] {
  return cards
    .filter((c) => c.price != null && (c.itemsPreview ?? []).some((i) => (i.productId && i.productId === productId) || (productSlug && i.productSlug === productSlug)))
    .slice(0, 3);
}

/** True when the store's order total is not the total on screen (more than half a shilling apart): no M-Pesa prompt may go out for it until the customer agrees. */
export function totalDiffers(shown: number, actual: number | null | undefined): boolean {
  return actual != null && Number.isFinite(actual) && Math.abs(actual - shown) >= 0.5;
}

/** The amount reward points are taken against: the lines outside combos (the store's points-eligible amount), plus delivery, less any promo. Never the combos. */
export function pointsBase(pointsEligible: number, delivery: number, promoDiscount: number): number {
  return pointsEligible + delivery - promoDiscount;
}

/** Pick the first kind whose name contains any keyword of a comma list (case-insensitive); else "ALL". */
export function kindFromKeywords(kinds: string[], param: string | null): string | "ALL" {
  // A whole kind name (as the home page's "See more combos" sends it) wins first, even if it holds a comma.
  const whole = (param ?? "").trim().toLowerCase();
  const exact = whole ? kinds.find((k) => k.trim().toLowerCase() === whole) : undefined;
  if (exact) return exact;
  const words = (param ?? "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (words.length === 0) return "ALL";
  // The words are in order of preference: the first word that names a kind wins, so "shop,...,farm" opens the shops, not the farms.
  for (const w of words) {
    const hit = kinds.find((k) => k.toLowerCase().includes(w));
    if (hit) return hit;
  }
  return "ALL";
}

/** How many product names a combo card shows before "…". */
export const CARD_PRODUCT_NAMES = 3;

/** The first few product names of a combo, and whether more follow (the card then ends in "…"). */
export function previewNames(items: { name: string }[] | null | undefined, max = CARD_PRODUCT_NAMES): { names: string[]; more: boolean } {
  const list = (items ?? []).map((i) => (i.name ?? "").trim()).filter(Boolean);
  return { names: list.slice(0, Math.max(0, max)), more: list.length > max };
}

/** How many combos the home list shows before it fades out into "See more combos". */
export const HOME_LIST_MAX = 5;

/** The first few combos of a list, and whether more are left out (then the list fades out). */
export function firstFew<T>(list: T[], max = HOME_LIST_MAX): { shown: T[]; more: boolean } {
  return { shown: list.slice(0, Math.max(0, max)), more: list.length > max };
}

const sameText = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Combos to show under a combo: the same kind of business first, then the same size, then the rest,
 *  each group in the shop's own order. The combo itself is left out. */
export function relatedCombos(all: ComboCard[], current: Pick<ComboCard, "slug" | "kind" | "size">, limit = 8): ComboCard[] {
  const score = (c: ComboCard) => (sameText(c.kind, current.kind) ? 2 : 0) + (c.size === current.size ? 1 : 0);
  return all
    .filter((c) => c.slug !== current.slug)
    .map((c, i) => ({ c, i, s: score(c) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, Math.max(0, limit))
    .map((x) => x.c);
}

/** Products under a combo: the combo's own products first, then products like them, taking one from each
 *  subcategory in turn so one kind does not fill the row. Each product once. */
export function relatedProducts<P extends { id: string; subcategoryId?: string | null }>(own: P[], similar: P[], limit = 8): P[] {
  const out: P[] = [];
  const seen = new Set<string>();
  const add = (p: P) => { if (out.length < limit && p?.id && !seen.has(p.id)) { seen.add(p.id); out.push(p); } };
  own.forEach(add);
  const groups = new Map<string, P[]>();
  for (const p of similar) {
    if (!p?.id || seen.has(p.id)) continue;
    const k = p.subcategoryId ?? "";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(p);
  }
  const queues = [...groups.values()];
  while (out.length < limit && queues.some((q) => q.length > 0)) {
    for (const q of queues) { const p = q.shift(); if (p) add(p); }
  }
  return out;
}

/** The store said no to what was asked (a 4xx, not a failure): its words tell the customer what to change. */
export function isRefusal(e: unknown): e is Error & { status: number } {
  if (!(e instanceof Error) || !("status" in e)) return false;
  const s = Number(e.status);
  return s >= 400 && s < 500 && s !== 408 && s !== 429;
}
