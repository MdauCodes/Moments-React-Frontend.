import { LoadingImg } from "@/components/combos/LoadingImg";
import { useState } from "react";
import { ArrowLeftRight, Minus, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { sizedImage } from "@/lib/cloudinaryImage";
import { ComboSheet } from "@/components/combos/ComboSheet";
import { comboApi } from "@/services/comboApi";
import { ksh, savingText } from "@/lib/comboSaving";
import { clampQuantity, differenceText, NOTHING_TO_SWAP, swappedQuantity } from "@/lib/comboSwapRules";
import { amountText, packOfText, sameLine, unitsPerPack, type ComboSwap } from "@/lib/combos";

/** One product of the combo as the customer has it now. */
export interface ProductRow {
  key: string;
  comboItemId: string;
  productId: string;
  packQuantity: number;
  name: string;
  packName: string | null;
  imageUrl: string | null;
  /** The product's raw unit name ("PKT", "PCS"), or null. */
  unit?: string | null;
  /** Price of one pack (or one unit). */
  unitPrice: number | null;
  quantity: number;
  /** Normal price of the line, and the combo saving on it. */
  lineTotal: number | null;
  saving: number | null;
  /** The combo's offer in percent, for the saving words. */
  percent: number | null;
  /** The least this line may go down to now. */
  lowest: number;
  /** False when one more would go past stock. */
  moreAllowed: boolean;
  /** One short line under the name ("In place of X", "No combo discount on this one"). */
  note?: string | null;
  /** Shown in amber: out of stock, or a pack no longer sold. */
  warn?: boolean;
  /** A Fixed combo's own amount for this product: a swap never goes under it. */
  slot?: { quantity: number; packQuantity: number } | null;
  /** The combo's own product here, to go back to after a swap. */
  original?: { productId: string; packQuantity: number; name: string; unitPrice: number | null; imageUrl: string | null; packName: string | null; unit?: string | null } | null;
}

/** What the customer picked in the swap sheet. quantity keeps the amount. */
export interface SwapPicked {
  productId: string;
  packQuantity: number;
  quantity: number;
  name: string;
  packName: string | null;
  imageUrl: string | null;
  unitPrice: number | null;
  unit?: string | null;
}

interface Props {
  slug: string;
  rows: ProductRow[];
  disabled?: boolean;
  onQuantity: (index: number, quantity: number) => void;
  onSwap: (index: number, to: SwapPicked) => void;
  /** Editable combos only: take a product out. */
  onRemove?: (index: number) => void;
}

function Photo({ url, name }: { url: string | null; name: string }) {
  return url ? (
    <LoadingImg {...sizedImage(url, "48px", 160)} alt="" loading="lazy" decoding="async" className="h-12 w-12 rounded-xl bg-white object-cover" data-testid="row-photo" />
  ) : (
    <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#efe7d6] font-display text-lg text-[#6b5a3a]">{(name.trim()[0] ?? "?").toUpperCase()}</span>
  );
}

/** "KSh 25 each", or "Carton of 40 pieces for KSh 7,200 · 120 pieces in all" (pack wording from the look and feel pass). */
export function packWords(quantity: number, packName: string | null, packQuantity: number, unitPrice: number | null, unit?: string | null): string {
  if (unitsPerPack(packName, packQuantity) <= 1) return unitPrice != null ? `${ksh(unitPrice)} ${amountText(1, null, 1, unit).per}` : "";
  const per = packOfText(packName, packQuantity, unit);
  const pack = per + (unitPrice != null ? ` for ${ksh(unitPrice)}` : "");
  const inside = amountText(quantity, packName, packQuantity, unit).inside;
  const all = quantity > 1 && inside ? inside.replace(/ inside$/, " in all") : null;
  return [pack, all].filter(Boolean).join(" · ");
}

/** The combo's products: one compact row each, with the amount changer and "Swap this". */
export function ComboProductsTable({ slug, rows, disabled, onQuantity, onSwap, onRemove }: Props) {
  const [sheet, setSheet] = useState<{ index: number; options: ComboSwap[] } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});

  async function openSwap(index: number) {
    const r = rows[index];
    setLoadingKey(r.key);
    try {
      const options = (await comboApi.swaps(slug, r.productId, r.packQuantity, r.comboItemId)).filter((o) => o.inStock && !sameLine(o, r));
      const back = r.original && !sameLine(r.original, r);
      if (options.length === 0 && !back) toast(NOTHING_TO_SWAP);
      else setSheet({ index, options });
    } catch {
      toast.error("We could not load the swaps just now. Please try again.");
    } finally {
      setLoadingKey(null);
    }
  }

  function pick(index: number, to: SwapPicked) {
    setSheet(null);
    onSwap(index, to);
  }

  const commitTyped = (i: number, r: ProductRow) => {
    const raw = typed[r.key];
    if (raw == null) return;
    setTyped((t) => { const n = { ...t }; delete n[r.key]; return n; });
    const q = clampQuantity(Number(raw), r.lowest);
    if (q !== r.quantity) onQuantity(i, q);
  };

  const current = sheet ? rows[sheet.index] : null;

  return (
    <>
      <ul className="divide-y divide-[#e7dfcd] rounded-2xl border border-[#e2d8c3] bg-white" data-testid="combo-products">
        {rows.map((r, i) => {
          const saving = r.lineTotal != null ? savingText({ price: r.lineTotal, saving: r.saving, percent: r.saving == null ? r.percent : null }) : null;
          const canLess = !disabled && r.quantity - 1 >= r.lowest;
          const canMore = !disabled && r.moreAllowed;
          return (
            <li key={r.key} className={`grid grid-cols-[48px_1fr_auto] gap-x-3 gap-y-2 p-3 ${r.warn ? "bg-amber-50" : ""}`} data-testid="combo-row">
              <Photo url={r.imageUrl} name={r.name} />
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm font-medium leading-snug">{r.name}</p>
                <p className="text-xs text-muted-foreground">
                  {packWords(r.quantity, r.packName, r.packQuantity, r.unitPrice, r.unit)}
                </p>
                {r.note && <p className={`text-xs ${r.warn ? "font-semibold text-amber-900" : "text-muted-foreground"}`} data-testid="row-note">{r.note}</p>}
              </div>
              <div className="text-right">
                {r.lineTotal != null && <p className="text-sm font-semibold tabular-nums" data-testid="row-total">{ksh(r.lineTotal)}</p>}
                {saving && <p className="text-xs font-semibold text-[#9b3a22]" data-testid="row-saving">{saving}</p>}
              </div>
              <div className="col-span-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1" role="group" aria-label={`Amount of ${r.name}`}>
                  <button type="button" onClick={() => onQuantity(i, r.quantity - 1)} disabled={!canLess} aria-label={`One fewer ${r.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d6cbb3] disabled:opacity-35"><Minus className="h-4 w-4" /></button>
                  <input
                    type="number" inputMode="numeric" min={r.lowest} aria-label={`How many ${r.name}`} data-testid="qty"
                    value={typed[r.key] ?? String(r.quantity)} disabled={disabled}
                    onChange={(e) => setTyped((t) => ({ ...t, [r.key]: e.target.value }))}
                    onBlur={() => commitTyped(i, r)}
                    onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                    className="h-11 w-14 rounded-lg border border-[#d6cbb3] bg-white text-center text-sm font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button type="button" onClick={() => onQuantity(i, r.quantity + 1)} disabled={!canMore} aria-label={`One more ${r.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[#d6cbb3] disabled:opacity-35"><Plus className="h-4 w-4" /></button>
                  {onRemove && (
                    <button type="button" onClick={() => onRemove(i)} disabled={disabled} aria-label={`Remove ${r.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-black/5"><X className="h-4 w-4" /></button>
                  )}
                </div>
                <button type="button" onClick={() => void openSwap(i)} disabled={disabled || loadingKey === r.key} data-testid="swap-this"
                  className={`inline-flex h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold disabled:opacity-50 ${r.warn ? "border-amber-500 bg-amber-100 text-amber-900" : "border-[#174d33]/40 text-[#174d33] hover:bg-[#e8f1ea]"}`}>
                  <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />{loadingKey === r.key ? "Looking…" : "Swap this"}
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {sheet && current && (
        <ComboSheet title={`Swap ${current.name}`} subtitle="You keep the same amount. The total updates when you pick." onClose={() => setSheet(null)}>
          <ul className="space-y-2" data-testid="swap-options">
            {current.original && !sameLine(current.original, current) && (() => {
              const o = current.original;
              const q = swappedQuantity(current, o.packQuantity, current.slot);
              const diff = o.unitPrice != null && current.lineTotal != null ? o.unitPrice * q - current.lineTotal : null;
              return (
                <li>
                  <button type="button" onClick={() => pick(sheet.index, { productId: o.productId, packQuantity: o.packQuantity, quantity: q, name: o.name, packName: o.packName, imageUrl: o.imageUrl, unitPrice: o.unitPrice, unit: o.unit ?? null })}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left hover:bg-[#f3efe4]" data-testid="swap-back">
                    <Photo url={o.imageUrl} name={o.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium leading-snug">Back to {o.name}</span>
                      <span className="block text-xs text-muted-foreground">The combo's own pick</span>
                    </span>
                    {diff != null && <span className="shrink-0 text-xs font-semibold">{differenceText(diff)}</span>}
                  </button>
                </li>
              );
            })()}
            {sheet.options.map((o) => {
              const pack = o.packQuantity ?? 1;
              const q = swappedQuantity(current, pack, current.slot);
              const diff = current.lineTotal != null ? o.unitPrice * q - current.lineTotal : null;
              return (
                <li key={`${o.productId}-${pack}`}>
                  <button type="button" onClick={() => pick(sheet.index, { productId: o.productId, packQuantity: pack, quantity: q, name: o.productName, packName: o.packName, imageUrl: o.imageUrl, unitPrice: o.unitPrice, unit: o.unit ?? null })}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left hover:bg-[#f3efe4]" data-testid="swap-option">
                    <Photo url={o.imageUrl} name={o.productName} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium leading-snug">{o.productName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {o.brand ? `${o.brand} · ` : ""}{packWords(q, o.packName, pack, o.unitPrice, o.unit)}{q !== current.quantity ? ` · ${q} of them` : ""}
                      </span>
                      {!o.getsDiscount && <span className="block text-xs text-muted-foreground">No combo discount on this one</span>}
                    </span>
                    {diff != null && (
                      <span className={`shrink-0 text-xs font-semibold ${diff > 0 ? "text-[#6b5a3a]" : diff < 0 ? "text-emerald-800" : ""}`} data-testid="swap-difference">{differenceText(diff)}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </ComboSheet>
      )}
    </>
  );
}
