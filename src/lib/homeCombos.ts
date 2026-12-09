import { bannerBadge, bannerHeadline, forKindText, type ComboCard } from "@/lib/combos";

// Home page combos: plain helpers for the search box and the featured card.

/** Words that mean the same kind of business. A word typed from any group finds the others. */
const SYNONYMS: string[][] = [
  ["cafe", "caf", "coffee", "tea", "espresso"],
  ["restaurant", "food", "takeaway", "takeout", "delivery", "hotel", "eatery", "kitchen"],
  ["bakery", "bake", "baker", "bread", "cake", "pastry", "cupcake"],
  ["juice", "smoothie", "drinks"],
  ["butcher", "butchery", "meat"],
  ["salon", "boutique", "beauty", "hair", "barber", "fashion", "clothes"],
  ["minimart", "supermarket", "grocery", "shop", "kiosk", "store", "retail"],
];

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function wordsOf(q: string): string[] {
  return plain(q).split(/[^a-z0-9]+/).filter(Boolean);
}

function cardText(c: ComboCard): string {
  return plain([c.name, c.kind, c.headline, c.tagline, c.description].filter(Boolean).join(" "));
}

/** True when every word typed is in the combo's words, or is a simple synonym of a word in them. */
export function homeMatches(c: ComboCard, q: string): boolean {
  const words = wordsOf(q);
  if (words.length === 0) return true;
  const hay = cardText(c);
  return words.every((w) => {
    if (hay.includes(w)) return true;
    return SYNONYMS.some((g) => g.some((s) => s.startsWith(w) || w.startsWith(s) && s.length > 3) && g.some((s) => hay.includes(s)));
  });
}

export function kindOf(c: ComboCard): string {
  return c.kind && c.kind.trim() ? c.kind.trim() : "Other";
}

/** "Ksh 1,302". */
export function ksh(n: number | null | undefined): string {
  return `Ksh ${Math.round(Number(n ?? 0)).toLocaleString("en-US")}`;
}

/** The small badge on the featured card: staff's words, else "Best for new <kind>". */
export function featuredBadge(c: ComboCard): string {
  if (c.badgeText && c.badgeText.trim()) return c.badgeText.trim();
  const k = c.kind?.trim();
  return k ? `Best for new ${k.toLowerCase()}` : (bannerBadge(c) ?? "Combo deal");
}

/** "Coffee Shop Small Combo · For cafes · 4 products, swap any". */
export function featuredLine(c: ComboCard): string {
  const n = c.itemsPreview?.length ?? 0;
  const parts = [c.name, forKindText(c.kind)];
  if (n > 0) parts.push(`${n} product${n === 1 ? "" : "s"}${c.editable ? ", swap any" : ""}`);
  return parts.filter(Boolean).join(" · ");
}

export { bannerHeadline };
