import { useId, useState } from "react";
import { insideView, swapsText, type ComboItemPreview } from "@/lib/combos";
import type { LookParts } from "@/lib/comboLook";

interface Props {
  items: ComboItemPreview[];
  /** Colours from the banner's look. */
  parts: Pick<LookParts, "sub" | "chip" | "panel">;
  /** Starts open (a page that has room). */
  defaultOpen?: boolean;
}

/** "What is inside": the first products shown, the next faded, "See what's inside" opens the whole list in place. */
export function ComboInsideList({ items, parts, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();
  if (items.length === 0) return null;
  const v = insideView(items, open);
  const row = (it: ComboItemPreview, i: number, faded = false) => {
    const swaps = open ? swapsText(it.replacementCount) : null;
    const pack = it.packName?.trim() || null;
    return (
      <li key={`${i}-${it.name}`} className={`flex items-baseline gap-2 py-1 text-sm ${faded ? "opacity-45" : ""}`} aria-hidden={faded || undefined}>
        <span className="shrink-0 font-semibold tabular-nums">{it.quantity}×</span>
        <span className="min-w-0 flex-1">
          <span className="font-medium">{it.name}</span>
          {pack && <span className="ml-1 text-xs" style={parts.sub}>· {pack}</span>}
        </span>
        {swaps && <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={parts.chip}>{swaps}</span>}
      </li>
    );
  };
  const total = items.length;
  return (
    <div className="rounded-xl px-3 py-2" style={parts.panel}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em]" style={parts.sub}>What is inside · {total} {total === 1 ? "product" : "products"}</p>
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
