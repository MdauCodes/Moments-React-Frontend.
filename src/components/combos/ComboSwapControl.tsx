import { ksh } from "@/lib/comboSaving";
import { useState } from "react";
import { comboApi } from "@/services/comboApi";
import { SwapListSkeleton } from "@/components/combos/ComboSkeletons";
import { amountText, sameLine, type ComboSwap } from "@/lib/combos";

export interface SwapTarget {
  productId: string;
  packQuantity: number | null;
}

interface Props {
  slug: string;
  /** The slot this swap is for (a combo item). The store lists only that slot's replacements. */
  comboItemId: string;
  /** The product and pack in this slot now. */
  current: SwapTarget;
  /** The combo's own (primary) product for this slot. Lets the customer go straight back to it. */
  original?: (SwapTarget & { name: string }) | null;
  highlight?: boolean;
  disabled?: boolean;
  onPick: (to: SwapTarget & { swap?: ComboSwap }) => void;
}

/** "Swap" for one product: lists only that slot's replacements, as the server sends them. */
export function ComboSwapControl({ slug, comboItemId, current, original, highlight, disabled, onPick }: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<ComboSwap[] | null>(null);
  const [origin, setOrigin] = useState<(SwapTarget & { name: string }) | null>(original ?? null);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (open) return setOpen(false);
    setOpen(true);
    setLoading(true);
    setError(null);
    try {
      setOptions(await comboApi.swaps(slug, current.productId, current.packQuantity, comboItemId));
      if (!original && !origin) {
        // The cart lines carry the slot id: the combo's own product for it is one lookup away.
        const detail = await comboApi.detail(slug);
        const slot = detail.items.find((i) => i.comboItemId === comboItemId);
        if (slot) setOrigin({ productId: slot.productId, packQuantity: slot.packQuantity ?? 1, name: slot.productName });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the replacements.");
    } finally {
      setLoading(false);
    }
  }

  const showOrigin = origin && !sameLine(origin, current);

  return (
    <div className="mt-1">
      <button
        type="button"
        disabled={disabled}
        onClick={toggle}
        className={`relative rounded-full border px-3 py-1 text-xs font-semibold before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-[''] disabled:opacity-50 ${
          highlight ? "border-amber-500 bg-amber-100 text-amber-900" : "border-border bg-background hover:bg-secondary"
        }`}
      >
        {open ? "Close" : "Swap"}
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-border bg-card p-2 text-sm" role="listbox" aria-label="Replacements">
          {loading && <SwapListSkeleton />}
          {error && <p className="p-2 text-xs text-destructive">{error}</p>}
          {!loading && !error && options && options.length === 0 && !showOrigin && (
            <p className="p-2 text-xs text-muted-foreground">No replacements for this product.</p>
          )}
          {showOrigin && (
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left hover:bg-secondary"
              onClick={() => { setOpen(false); onPick({ productId: origin.productId, packQuantity: origin.packQuantity }); }}
            >
              <span>Back to {origin.name}</span>
            </button>
          )}
          {(options ?? []).map((o) => {
            const isCurrent = sameLine(o, current);
            return (
              <button
                key={`${o.productId}-${o.packQuantity ?? 1}`}
                type="button"
                role="option"
                aria-selected={isCurrent}
                disabled={!o.inStock || isCurrent}
                className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left hover:bg-secondary disabled:opacity-50"
                onClick={() => { setOpen(false); onPick({ productId: o.productId, packQuantity: o.packQuantity ?? 1, swap: o }); }}
              >
                <span>
                  <span className="font-medium">{o.productName}</span>
                  {o.packName && <span className="text-xs text-muted-foreground"> · {o.packName}</span>}
                  {!o.inStock && <span className="ml-1 text-xs text-destructive">Out of stock</span>}
                  {o.inStock && !o.getsDiscount && <span className="ml-1 text-xs text-muted-foreground">No offer on this one</span>}
                  {isCurrent && <span className="ml-1 text-xs text-muted-foreground">Chosen</span>}
                </span>
                <span className="shrink-0 text-right text-xs">
                  <span className="block">{ksh(o.unitPrice)} {(o.packQuantity ?? 1) > 1 ? "a pack" : amountText(1, null, 1, o.unit).per}</span>
                  {o.comboTotalToPay != null && <span className="block text-muted-foreground">Combo {ksh(o.comboTotalToPay)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
