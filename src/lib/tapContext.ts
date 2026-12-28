// What a WhatsApp tap was about (WHATSAPP-TAPS-CONTRACT.md): only ids, pack size, tier and quantity, never names,
// prices or anything about the person. A page registers a getter that is read at the moment of the tap; a link about
// one specific thing carries its own answer in a data attribute, which wins. Nothing here may stop the chat opening.
import { useEffect, useRef } from "react";

export interface TapItem {
  productId: string;
  tierId: string | null;
  packQuantity: number;
  quantity: number;
}

export interface TapComboLine {
  comboItemId?: string | null;
  productId: string;
  packQuantity: number;
  quantity: number;
}

export interface TapCombo {
  slug: string;
  lines?: TapComboLine[];
}

export interface TapAbout {
  source: "CART" | "PRODUCT" | "COMBO";
  items?: TapItem[];
  combos?: TapCombo[];
}

export type TapGetter = () => TapAbout | null | undefined;

export const ABOUT_ATTR = "data-tap-about";

// One more than the store takes: it then knows something was left out and marks the value as incomplete.
const MAX_ITEMS = 40 + 1;
const MAX_COMBOS = 10 + 1;
const MAX_LINES = 40 + 1;
const MAX_QUANTITY = 100000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getters: { current: TapGetter }[] = [];

/** Registers what this page is showing for as long as it is mounted. */
export function useTapContext(get: TapGetter): void {
  const latest = useRef(get);
  latest.current = get;
  useEffect(() => {
    getters.push(latest);
    return () => {
      const i = getters.lastIndexOf(latest);
      if (i >= 0) getters.splice(i, 1);
    };
  }, []);
}

/** The attribute for a link about one specific thing: `<a {...aboutAttr(about)}>`. */
export function aboutAttr(about: TapAbout): { [ABOUT_ATTR]: string } {
  return { [ABOUT_ATTR]: JSON.stringify(about) };
}

const id = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;
const count = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_QUANTITY;
const pack = (v: unknown): number => (count(v) ? v : 1);
/** A quantity we cannot use goes as 0: the store leaves that line out and says the value is not complete. */
const amount = (v: unknown): number => (count(v) ? v : 0);

/** Only the agreed fields, inside the agreed limits; undefined when nothing is left to say. */
export function cleanAbout(raw: any): TapAbout | undefined {
  if (!raw || !["CART", "PRODUCT", "COMBO"].includes(raw.source)) return undefined;
  const items: TapItem[] = (Array.isArray(raw.items) ? raw.items : [])
    .filter((i: any) => i && id(i.productId))
    .slice(0, MAX_ITEMS)
    .map((i: any) => ({
      productId: i.productId,
      // Pages make up ids such as "tier-0" for tiers the store sent without one.
      tierId: typeof i.tierId === "string" && UUID.test(i.tierId) ? i.tierId : null,
      packQuantity: pack(i.packQuantity),
      quantity: amount(i.quantity),
    }));
  const combos: TapCombo[] = (Array.isArray(raw.combos) ? raw.combos : [])
    .filter((c: any) => c && id(c.slug))
    .slice(0, MAX_COMBOS)
    .map((c: any) => {
      const lines: TapComboLine[] = (Array.isArray(c.lines) ? c.lines : [])
        .filter((l: any) => l && id(l.productId))
        .slice(0, MAX_LINES)
        .map((l: any) => ({
          comboItemId: id(l.comboItemId) ? l.comboItemId : null,
          productId: l.productId,
          packQuantity: pack(l.packQuantity),
          quantity: amount(l.quantity),
        }));
      return lines.length ? { slug: c.slug, lines } : { slug: c.slug };
    });
  if (!items.length && !combos.length) return undefined;
  return { source: raw.source, ...(items.length ? { items } : {}), ...(combos.length ? { combos } : {}) };
}

/** Read at tap time: the link's own answer, else the newest page that has one. */
export function readTapAbout(override?: string | null): TapAbout | undefined {
  if (override) {
    try {
      const own = cleanAbout(JSON.parse(override));
      if (own) return own;
    } catch {
      /* fall back to the page */
    }
  }
  for (let i = getters.length - 1; i >= 0; i -= 1) {
    try {
      const about = cleanAbout(getters[i].current());
      if (about) return about;
    } catch {
      /* the chat still opens, only without details */
    }
  }
  return undefined;
}
