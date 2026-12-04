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
  wholeSetsInStock: number | null;
  version: number;
  inStock: boolean;
  unavailableReason?: "PACK_NO_LONGER_SOLD" | "OUT_OF_STOCK" | string | null;
  unavailableMessage?: string | null;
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
}

export interface ComboDetail {
  combo: ComboCard;
  description: string | null;
  startsAt: string | null;
  endsAt: string | null;
  items: ComboItemView[];
  rules: string[];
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

/** Same lines with slot `index` changed to the replacement. The slot (comboItemId) and its quantity never change. */
export function swapLine(
  lines: LineInput[],
  index: number,
  to: { productId: string; packQuantity: number | null },
): LineInput[] {
  if (index < 0 || index >= lines.length) return lines;
  return lines.map((l, i) =>
    i === index ? { comboItemId: l.comboItemId ?? null, productId: to.productId, packQuantity: to.packQuantity ?? 1, quantity: l.quantity } : l,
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

/** Kinds of business in alphabetical order ("Other" last); inside a kind: small, medium, big, then name. */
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
