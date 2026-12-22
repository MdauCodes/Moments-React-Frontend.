import type { ComboCard, ComboItemPreview } from "@/lib/combos";
import { groupFamilies } from "@/lib/comboFamilies";

// Fair combo search: a combo shows only when it really matches, and the everyday view never has more than two.

/** Combos in the "All" view, best match included. */
export const COMBOS_IN_ALL = 2;
const FILLER = new Set(["combo", "pack", "the", "and", "for", "a", "of", "set", "kit"]);

/** Simple plurals are the same word: cup/cups, box/boxes, berry/berries. */
function stem(word: string): string {
  let w = word;
  if (/(x|ch|sh|ss)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 2 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w.length > 3 && w.endsWith("ie") ? `${w.slice(0, -2)}y` : w;
}

interface Word { raw: string; stem: string }
interface QueryWord extends Word { partialOk: boolean }

const allWords = (text: string | null | undefined): Word[] =>
  (text ?? "").normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((raw) => ({ raw, stem: stem(raw) }));
const realWords = (text: string | null | undefined): Word[] => allWords(text).filter((w) => !FILLER.has(w.stem));

/** Only the last word typed may be unfinished, and only from 3 letters. */
function queryWords(query: string): { typed: number; words: QueryWord[] } {
  const all = allWords(query);
  const words = all
    .map((w, i) => ({ ...w, partialOk: i === all.length - 1 && w.raw.length >= 3 }))
    .filter((w) => !FILLER.has(w.stem));
  return { typed: all.length, words };
}

const wordHit = (q: QueryWord, w: Word): "whole" | "partial" | null =>
  w.stem === q.stem ? "whole" : q.partialOk && w.raw.startsWith(q.raw) ? "partial" : null;

/** True: every word matches whole. False: they all match, the last one only as a start. Null: no match. */
function matchAll(query: QueryWord[], text: Word[]): boolean | null {
  let whole = true;
  for (const q of query) {
    const hits = text.map((w) => wordHit(q, w));
    if (hits.includes("whole")) continue;
    if (!hits.includes("partial")) return null;
    whole = false;
  }
  return whole;
}

export type ComboMatch = "NAME" | "KIND" | "INSIDE" | "BROWSE";
const ORDER: Record<ComboMatch, number> = { NAME: 0, KIND: 1, INSIDE: 2, BROWSE: 3 };

export interface ComboHit {
  card: ComboCard;
  match: ComboMatch;
  whole: boolean;
  /** INSIDE only: the part of the combo's value made up by the matching products, 0 to 1. */
  share: number;
  reason: string;
}

export interface ComboSearchResult {
  /** The one combo allowed above the products. */
  best: ComboHit | null;
  /** The rest of what the "All" view shows. */
  others: ComboHit[];
  /** Every matching combo, in rank order. */
  all: ComboHit[];
  total: number;
}

const NOTHING: ComboSearchResult = { best: null, others: [], all: [], total: 0 };

export const buyable = (c: ComboCard) => c.inStock && typeof c.price === "number" && c.price > 0;

const itemValue = (i: ComboItemPreview): number => {
  const v = Number(i.lineTotal ?? Number(i.unitPrice ?? 0) * i.quantity);
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** The products the combo goes with right now: one that nothing can fill is left out, so it must not be promised. */
function itemsNow(c: ComboCard): ComboItemPreview[] {
  const out = new Set(c.leftOut ?? []);
  return (c.itemsPreview ?? []).filter((i) => i.inStock !== false && !out.has(i.name));
}

function countText(c: ComboCard): string {
  const n = itemsNow(c).length;
  return n === 0 ? "Combo" : `Combo, ${n} ${n === 1 ? "product" : "products"}`;
}

function matchCombo(card: ComboCard, words: QueryWord[]): ComboHit | null {
  const inName = matchAll(words, realWords(card.name));
  if (inName !== null) return { card, match: "NAME", whole: inName, share: 0, reason: countText(card) };
  const inKind = matchAll(words, realWords(card.kind));
  if (inKind !== null) return { card, match: "KIND", whole: inKind, share: 0, reason: countText(card) };
  const items = itemsNow(card);
  const found = items
    .map((item) => ({ item, whole: matchAll(words, allWords(item.name)) }))
    .filter((x) => x.whole !== null);
  if (found.length === 0) return null;
  const whole = found.some((x) => x.whole);
  const used = found.filter((x) => x.whole === whole).map((x) => x.item);
  const total = items.reduce((s, i) => s + itemValue(i), 0);
  const share = total > 0 ? used.reduce((s, i) => s + itemValue(i), 0) / total : 0;
  const main = used.reduce((a, b) => (itemValue(b) > itemValue(a) ? b : a));
  return { card, match: "INSIDE", whole, share, reason: `Combo, has ${main.name}` };
}

const byRank = (a: ComboHit, b: ComboHit) =>
  Number(b.whole) - Number(a.whole) ||
  ORDER[a.match] - ORDER[b.match] ||
  b.share - a.share ||
  (a.card.price ?? 0) - (b.card.price ?? 0) ||
  a.card.name.localeCompare(b.card.name);

/** How much of the combo's name the query covers, 0 to 1. */
function coverage(card: ComboCard, words: QueryWord[]): number {
  const name = [...new Map(realWords(card.name).map((w) => [w.stem, w])).values()];
  if (name.length === 0) return 0;
  return name.filter((w) => words.some((q) => wordHit(q, w))).length / name.length;
}

function bestMatch(hits: ComboHit[], words: QueryWord[]): ComboHit | null {
  if (new Set(words.map((w) => w.stem)).size < 2) return null;
  const named = hits
    .filter((h) => h.match === "NAME")
    .map((hit) => ({ hit, cover: coverage(hit.card, words) }))
    .filter((x) => x.cover >= 0.6)
    .sort((a, b) => b.cover - a.cover);
  if (named.length === 0 || (named.length > 1 && named[1].cover === named[0].cover)) return null;
  return named[0].hit;
}

export function searchCombos(cards: ComboCard[], query: string): ComboSearchResult {
  const { typed, words } = queryWords(query);
  if (typed === 0) return NOTHING;
  const all = cards
    .filter(buyable)
    .map((card) => (words.length === 0 ? ({ card, match: "BROWSE", whole: true, share: 0, reason: countText(card) } as ComboHit) : matchCombo(card, words)))
    .filter((h): h is ComboHit => h !== null)
    .sort(byRank);
  if (all.length === 0) return NOTHING;
  // only the family of each card is taken from groupFamilies, never its order (it puts Christmas first in season)
  const family = new Map<string, string>();
  for (const f of groupFamilies(cards)) for (const m of f.members) family.set(m.id, f.key);
  const best = bestMatch(all, words);
  const used = new Set<string>(best ? [family.get(best.card.id) ?? best.card.id] : []);
  const others: ComboHit[] = [];
  for (const h of all) {
    if (others.length + (best ? 1 : 0) >= COMBOS_IN_ALL) break;
    const key = family.get(h.card.id) ?? h.card.id;
    if (used.has(key)) continue;
    used.add(key);
    others.push(h);
  }
  return { best, others, all, total: all.length };
}

// The All / Products only / Combos only choice, kept for the visit and shared by the search box and /products.
export type SearchMode = "all" | "products" | "combos";
const MODE_KEY = "moments.searchMode.v1";
const listeners = new Set<() => void>();
/** Used only when the browser would not store the choice. */
let unsaved: SearchMode | null = null;

export function readSearchMode(): SearchMode {
  try {
    const v = window.sessionStorage.getItem(MODE_KEY);
    if (unsaved) return unsaved;
    return v === "products" || v === "combos" ? v : "all";
  } catch {
    return unsaved ?? "all";
  }
}

export function writeSearchMode(mode: SearchMode): void {
  try {
    window.sessionStorage.setItem(MODE_KEY, mode);
    unsaved = null;
  } catch {
    unsaved = mode;
  }
  listeners.forEach((l) => l());
}

export function subscribeSearchMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
