import type { ComboCard } from "@/lib/combos";

/** The last combo list this browser tab got, so moving between pages shows combos at once. Prices here are only for looking:
 *  the cart and checkout always get theirs from the store. Kept apart from the hook so tests can empty it. */
const KEY = "moments-combo-list-v1";
/** Younger than this: used as it is. Older: shown at once, and a new one is fetched behind it. */
export const COMBO_LIST_FRESH_MS = 60_000;
/** Older than this: not shown at all. */
export const COMBO_LIST_MAX_MS = 10 * 60_000;

/** How long one call for the list may take before the page says it could not load. */
export const COMBO_LIST_WAIT_MS = 30_000;

/** The list being fetched now: every section on the page shares the one answer. */
export const comboListFlight: { current: Promise<ComboCard[]> | null } = { current: null };

export function keptComboList(now = Date.now()): { cards: ComboCard[]; age: number } | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const { at, cards } = JSON.parse(raw) as { at: number; cards: ComboCard[] };
    const age = now - at;
    return Array.isArray(cards) && age >= 0 && age < COMBO_LIST_MAX_MS ? { cards, age } : null;
  } catch {
    return null;
  }
}

/** Staff changed a combo in this tab: the shop pages must ask the store again. */
export function forgetComboList(): void {
  comboListFlight.current = null;
  try { window.sessionStorage.removeItem(KEY); } catch { /* nothing kept */ }
}

export function keepComboList(cards: ComboCard[], now = Date.now()): void {
  try { window.sessionStorage.setItem(KEY, JSON.stringify({ at: now, cards })); } catch { /* full or blocked: it is fetched again next time */ }
}
