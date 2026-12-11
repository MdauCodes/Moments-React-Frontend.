/**
 * Combo swap rules on the shop side (owner, 11 Dec 2026). The store checks all of them again; these keep the buttons honest.
 * - Swaps keep the amount: a swap to another pack size keeps the number of pieces (2 bales of 100 = 200 single bags).
 * - A customer may take more of anything. Fewer only as far as the combo allows: on a Fixed combo the amount shown is the
 *   least; on an editable combo the value must stay at or above its lowest value.
 * - The profit margin floor comes later (its percent is not chosen yet): see MARGIN_FLOOR_PERCENT.
 */
import { ksh } from "@/lib/comboSaving";

/** The owner's margin floor, in percent over cost. Null until cost prices come over from Riseller; nothing checks it yet. */
export const MARGIN_FLOOR_PERCENT: number | null = null;

/** Packs of `toPack` that hold at least the same pieces as `quantity` packs of `fromPack` (at least 1). */
export function sameAmount(quantity: number, fromPack: number | null | undefined, toPack: number | null | undefined): number {
  const from = Math.max(1, fromPack ?? 1);
  const to = Math.max(1, toPack ?? 1);
  return Math.max(1, Math.ceil((quantity * from) / to));
}

export interface LowestInput {
  /** True for a combo with a lowest value (customers change it freely above that value). */
  editable: boolean;
  /** The least of this line in its pack on a Fixed combo (the combo's own amount). */
  minQuantity: number;
  quantity: number;
  unitPrice: number | null | undefined;
  /** The combo's value now (normal prices, all lines). */
  value: number | null | undefined;
  lowestValue: number | null | undefined;
}

/** The smallest amount this line may go down to now. */
export function lowestQuantity(i: LowestInput): number {
  if (!i.editable) return Math.max(1, i.minQuantity);
  const unit = Number(i.unitPrice ?? 0);
  const lowest = Number(i.lowestValue ?? 0);
  if (!(unit > 0) || !(lowest > 0) || i.value == null) return 1;
  const others = Number(i.value) - unit * i.quantity;
  const need = Math.ceil((lowest - others) / unit - 1e-9);
  return Math.min(i.quantity, Math.max(1, need));
}

/** Whether "one fewer" is allowed now. */
export function canLower(i: LowestInput): boolean {
  return i.quantity - 1 >= lowestQuantity(i);
}

/** A typed amount brought inside the rules: never below the lowest, never above the store's limit. */
export function clampQuantity(wanted: number, lowest: number, max = 100_000): number {
  if (!Number.isFinite(wanted)) return lowest;
  return Math.min(max, Math.max(lowest, Math.round(wanted)));
}

/**
 * The amount after a swap: the same pieces in the new pack, and on a Fixed combo never under the slot's own amount in that
 * pack (slotQuantity packs of slotPack).
 */
export function swappedQuantity(
  line: { quantity: number; packQuantity: number },
  toPack: number | null | undefined,
  slot?: { quantity: number; packQuantity: number } | null,
): number {
  const kept = sameAmount(line.quantity, line.packQuantity, toPack);
  return slot ? Math.max(kept, sameAmount(slot.quantity, slot.packQuantity, toPack)) : kept;
}

/** The price difference of a swap for this amount, in plain words. */
export function differenceText(diff: number | null | undefined): string {
  const d = Math.round(Number(diff ?? 0));
  if (d === 0) return "Same price";
  return d > 0 ? `${ksh(d)} more` : `${ksh(-d)} less`;
}

/** What a customer can swap, in a few words: "Swap Tech ↔ Pan", "Swap Tech, Pan or Dune", "Swap 2 products". */
export function swapHeadline(brands: ReadonlyArray<string> | null | undefined, swapSlots: number | null | undefined): string | null {
  const b = (brands ?? []).filter((x) => x && x.trim());
  if (b.length === 2) return `Swap ${b[0]} ↔ ${b[1]}`;
  if (b.length > 2) return `Swap ${b.slice(0, -1).join(", ")} or ${b[b.length - 1]}`;
  const n = swapSlots ?? 0;
  if (n > 0) return n === 1 ? "Swap 1 product" : `Swap ${n} products`;
  return null;
}

/** The short note when a product has nothing to swap to. */
export const NOTHING_TO_SWAP = "Nothing to swap for this one yet. It is our best pick.";
