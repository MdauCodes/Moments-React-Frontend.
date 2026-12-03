import { useState } from "react";
import { comboApi } from "@/services/comboApi";
import { fmtKes, sameLine, type ComboSwap } from "@/lib/combos";

export interface SwapTarget {
  productId: string;
  pricingTierId: string | null;
}

interface Props {
  slug: string;
  /** The product and pack in this slot now. */
  current: SwapTarget;
  /** The combo's own product for this slot, when known (detail page). Lets the customer go back. */
  original?: (SwapTarget & { name: string }) | null;
  /** Other products currently in the combo; used to find the original when it is not known. */
  siblings?: SwapTarget[];
  highlight?: boolean;
  disabled?: boolean;
  onPick: (to: SwapTarget & { swap?: ComboSwap }) => void;
}

/** "Swap" for one product: lists only that product's replacements, as the server sends them. */
export function ComboSwapControl({ slug, current, original, siblings, highlight, disabled, onPick }: Props) {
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
      const list = await comboApi.swaps(slug, current.productId, current.pricingTierId);
      setOptions(list);
      if (!original && siblings) {
        // The cart does not say which product was the combo's own: find the slot's first product.
        const detail = await comboApi.detail(slug);
        const candidates = detail.items.filter((i) => !siblings.some((s) => sameLine(s, { productId: i.productId, pricingTierId: i.pricingTierId })) || sameLine(current, { productId: i.productId, pricingTierId: i.pricingTierId }));
        let found = candidates.find((i) => i.productId === current.productId) ?? null;
        if (!found) {
          for (const c of candidates) {
            const rs = await comboApi.swaps(slug, c.productId, c.pricingTierId);
            if (rs.some((r) => sameLine(r, current))) { found = c; break; }
          }
        }
        if (found && !sameLine(found, current)) {
          setOrigin({ productId: found.productId, pricingTierId: found.pricingTierId, name: found.productName });
        }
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
        className={`rounded-full border px-3 py-1 text-xs font-semibold disabled:opacity-50 ${
          highlight ? "border-amber-500 bg-amber-100 text-amber-900" : "border-border bg-background hover:bg-secondary"
        }`}
      >
        {open ? "Close" : "Swap"}
      </button>
      {open && (
        <div className="mt-2 rounded-xl border border-border bg-card p-2 text-sm" role="listbox" aria-label="Replacements">
          {loading && <p className="p-2 text-xs text-muted-foreground">Loading…</p>}
          {error && <p className="p-2 text-xs text-destructive">{error}</p>}
          {!loading && !error && options && options.length === 0 && !showOrigin && (
            <p className="p-2 text-xs text-muted-foreground">No replacements for this product.</p>
          )}
          {showOrigin && (
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left hover:bg-secondary"
              onClick={() => { setOpen(false); onPick({ productId: origin.productId, pricingTierId: origin.pricingTierId }); }}
            >
              <span>Back to {origin.name}</span>
            </button>
          )}
          {(options ?? []).map((o) => {
            const isCurrent = sameLine(o, current);
            return (
              <button
                key={`${o.productId}-${o.pricingTierId ?? ""}`}
                type="button"
                role="option"
                aria-selected={isCurrent}
                disabled={!o.inStock || isCurrent}
                className="flex w-full items-center justify-between gap-3 rounded-lg p-2 text-left hover:bg-secondary disabled:opacity-50"
                onClick={() => { setOpen(false); onPick({ productId: o.productId, pricingTierId: o.pricingTierId, swap: o }); }}
              >
                <span>
                  <span className="font-medium">{o.productName}</span>
                  {o.packName && <span className="text-xs text-muted-foreground"> · {o.packName}</span>}
                  {!o.inStock && <span className="ml-1 text-xs text-destructive">Out of stock</span>}
                  {o.inStock && !o.getsDiscount && <span className="ml-1 text-xs text-muted-foreground">No offer on this one</span>}
                  {isCurrent && <span className="ml-1 text-xs text-muted-foreground">Chosen</span>}
                </span>
                <span className="shrink-0 text-right text-xs">
                  <span className="block">{fmtKes(o.unitPrice)} each</span>
                  {o.comboTotalToPay != null && <span className="block text-muted-foreground">Combo {fmtKes(o.comboTotalToPay)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
