import { ksh } from "@/lib/comboSaving";
import { useId, useState } from "react";
import { sizedImage } from "@/lib/cloudinaryImage";
import { LoadingImg } from "@/components/combos/LoadingImg";
import { amountText, insideView, swappedNote, swapsText, type ComboItemPreview } from "@/lib/combos";
import type { LookParts } from "@/lib/comboLook";

interface Props {
  items: ComboItemPreview[];
  /** Colours from the banner's look. */
  parts: Pick<LookParts, "sub" | "chip" | "panel">;
  /** Starts open (a page that has room). */
  defaultOpen?: boolean;
  /** Show each product's photo (a letter tile when it has none) and its price each: the live combo page. */
  photos?: boolean;
}

/** "What is inside": the first products shown, the next faded, "See what's inside" opens the whole list in place. */
export function ComboInsideList({ items, parts, defaultOpen = false, photos = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();
  if (items.length === 0) return null;
  const v = insideView(items, open);
  const row = (it: ComboItemPreview, i: number, faded = false) => {
    const swaps = open ? swapsText(it.replacementCount) : null;
    const amount = amountText(it.quantity, it.packName, it.packQuantity, it.unit);
    return (
      <li key={`${i}-${it.name}`} className={`flex items-center gap-3 py-1.5 text-sm ${faded ? "opacity-45" : ""}`} aria-hidden={faded || undefined}>
        {photos && (
          it.imageUrl ? (
            <LoadingImg {...sizedImage(it.imageUrl, "48px", 160)} alt={it.name} loading="lazy" decoding="async" className="h-12 w-12 shrink-0 self-center rounded-lg bg-white object-cover" data-testid="inside-photo" />
          ) : (
            <span role="img" aria-label={it.name} data-testid="inside-initial" className="flex h-12 w-12 shrink-0 items-center justify-center self-center rounded-lg bg-white/70 font-display text-lg text-[#6b6a60]">{(it.name.trim()[0] ?? "?").toUpperCase()}</span>
          )
        )}
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{it.name}</span>
          <span className="block text-xs" style={parts.sub} data-testid="inside-amount">
            <span className="font-semibold">{amount.main}</span>{amount.inside && <>, {amount.inside}</>}
          </span>
          {swappedNote(it.autoSwappedFrom) && <span className="block text-xs" style={parts.sub} data-testid="inside-swapped">{swappedNote(it.autoSwappedFrom)}</span>}
        </span>
        {photos && it.unitPrice != null && <span className="shrink-0 text-xs font-semibold tabular-nums" data-testid="inside-price">{ksh(it.unitPrice)} {amount.per}</span>}
        {swaps && <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={parts.chip}>{swaps}</span>}
      </li>
    );
  };
  const total = items.length;
  return (
    <div className="rounded-xl px-3 py-2" style={parts.panel}>
      <p className="text-xs font-semibold" style={parts.sub}>What is inside · {total} {total === 1 ? "product" : "products"}</p>
      <ul id={listId} className="mt-1">
        {v.shown.map((it, i) => row(it, i))}
        {v.faded.map((it, i) => row(it, v.shown.length + i, true))}
      </ul>
      {!open && v.hiddenCount > 0 && <p className="text-xs" style={parts.sub}>and {v.hiddenCount} more</p>}
      {v.canExpand && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
          className="mt-1 inline-flex items-center gap-1 rounded text-sm font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          {open ? "Show less" : "See what's inside"}
          <span aria-hidden="true">{open ? "▴" : "▾"}</span>
        </button>
      )}
    </div>
  );
}
