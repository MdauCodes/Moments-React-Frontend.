import { COMBO_SIZES, type ComboCard, type ComboSize } from "@/lib/combos";
import { isChristmasSeason } from "@/lib/season";

// Combos come in families of up to 3 sizes. The store has no family field today, so a family is found by
// (1) an explicit familyId/family on the card when the store sends one, else (2) the same kind of business and
// the same name once the size words (Launch, Boost, Mega, Starter, Growing, Chain, Ka-sherehe...) are removed.
// A family only forms when its members all have different sizes; anything else stays a single card.

/** What customers see for the SMALL / MEDIUM / BIG position of a business combo. */
export const FAMILY_SIZE_LABEL: Record<ComboSize, string> = { SMALL: "Starter", MEDIUM: "Growing", BIG: "Chain" };

// Longest first so "Sherehe Overflow" goes as one; "Pack" is dropped so "X Overflow" and "X ... Pack" match.
const SIZE_WORDS = /\b(sherehe\s+overflow|sherehe\s+kuu|ka-?\s?sherehe|launch|boost|mega|starter|growing|chain|overflow|pack)\b/gi;
const CHRISTMAS_WORDS: Array<[RegExp, string]> = [
  [/ka-?\s?sherehe/i, "Ka-sherehe"],
  [/sherehe\s+kuu/i, "Sherehe Kuu"],
  [/\boverflow\b/i, "Overflow"],
];

/** The size name to show on a card: Christmas sizes keep their own names, the rest are Starter/Growing/Chain by size. */
export function sizeLabel(c: Pick<ComboCard, "name" | "size">): string {
  for (const [re, label] of CHRISTMAS_WORDS) if (re.test(c.name)) return label;
  return FAMILY_SIZE_LABEL[c.size] ?? c.size;
}

function explicitFamily(c: ComboCard): string | null {
  const x = c as ComboCard & { familyId?: string | null; family?: string | null };
  const v = x.familyId ?? x.family;
  return v != null && String(v).trim() ? `id:${String(v).trim().toLowerCase()}` : null;
}

export function familyKey(c: ComboCard): string | null {
  const e = explicitFamily(c);
  if (e) return e;
  if (!c.kind) return null;
  const base = c.name.replace(SIZE_WORDS, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().toLowerCase();
  return `${c.kind.trim().toLowerCase()}|${base}`;
}

export interface ComboFamily {
  key: string;
  /** Members, small to big. One member means a single card. */
  members: ComboCard[];
}

const rank = (s: ComboSize) => COMBO_SIZES.indexOf(s);

/** The member shown first: the middle size when there is one, else the middle of the list. */
export function defaultMember(f: ComboFamily): ComboCard {
  return f.members.find((m) => m.size === "MEDIUM") ?? f.members[Math.floor(f.members.length / 2)];
}

/** A Christmas combo: its kind of business says Christmas, or its name has a Christmas size word. */
export function isChristmasCombo(c: Pick<ComboCard, "name" | "kind">): boolean {
  if (c.kind && /christmas|x-?mas|festive/i.test(c.kind)) return true;
  return CHRISTMAS_WORDS.some(([re]) => re.test(c.name));
}

/** In the Christmas season, Christmas first (owner, 12 Dec 2026); the order is otherwise kept. */
export function christmasFirst<T>(list: T[], isXmas: (t: T) => boolean, now: Date = new Date()): T[] {
  if (!isChristmasSeason(now)) return list;
  return [...list.filter(isXmas), ...list.filter((t) => !isXmas(t))];
}

/** One entry per family, in the order the first member appears; Christmas families first in season. */
export function groupFamilies(cards: ComboCard[], now: Date = new Date()): ComboFamily[] {
  return christmasFirst(groupFamiliesInOrder(cards), (f) => f.members.some(isChristmasCombo), now);
}

function groupFamiliesInOrder(cards: ComboCard[]): ComboFamily[] {
  const buckets = new Map<string, ComboCard[]>();
  for (const c of cards) {
    const k = familyKey(c);
    if (k) buckets.set(k, [...(buckets.get(k) ?? []), c]);
  }
  const out: ComboFamily[] = [];
  const done = new Set<string>();
  for (const c of cards) {
    const k = familyKey(c);
    const b = k ? buckets.get(k) : undefined;
    if (k && b && b.length > 1 && new Set(b.map((m) => m.size)).size === b.length) {
      if (done.has(k)) continue;
      done.add(k);
      out.push({ key: k, members: [...b].sort((x, y) => rank(x.size) - rank(y.size)) });
    } else {
      out.push({ key: `one:${c.id}`, members: [c] });
    }
  }
  return out;
}

/** Families that have a combo of this size (all of them for "ALL"). */
export function filterFamiliesBySize(fs: ComboFamily[], size: ComboSize | "ALL"): ComboFamily[] {
  return size === "ALL" ? fs : fs.filter((f) => f.members.some((m) => m.size === size));
}

export const FREE_DELIVERY_FROM = 5000;
export const qualifiesFreeDelivery = (c: Pick<ComboCard, "price">) => c.price != null && c.price >= FREE_DELIVERY_FROM;

export function whatsappAskHref(number: string | null | undefined, c: Pick<ComboCard, "name" | "size" | "slug">, origin = "https://momentspackaging.com"): string {
  const text = `Hi Moments, I'm interested in the ${c.name} (${sizeLabel(c)}) combo: ${origin}/combos/${c.slug}`;
  const n = String(number ?? "").replace(/[^0-9]/g, "");
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
