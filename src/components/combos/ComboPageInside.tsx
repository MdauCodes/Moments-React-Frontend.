import { useEffect, useId, useState, type ReactNode } from "react";
import { sizedImage } from "@/lib/cloudinaryImage";
import { LoadingImg } from "@/components/combos/LoadingImg";
import { ksh } from "@/lib/comboSaving";

/** One row of "What's inside": the product as it is now, and anything the customer should know about it. */
export interface InsideRow {
  key: string;
  name: string;
  imageUrl: string | null;
  /** "4 packets", "2 pieces". */
  amount: string;
  lineTotal: number | null;
  notes: Array<{ text: string; warn?: boolean }>;
}

/** The compact list, and "Change or swap items" which opens the editing controls in place. Closed until asked for,
 *  or until something needs the customer (`needs`); it never snaps shut by itself once they fix it. */
export function ComboPageInside({ rows, leftOut, needs, children }: { rows: InsideRow[]; leftOut: string | null; needs: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(needs);
  const panelId = useId();
  useEffect(() => { if (needs) setOpen(true); }, [needs]);
  return (
    <div id="inside" className="scroll-mt-24" data-testid="combo-inside">
      <h2 id="your-combo" className="scroll-mt-24 font-display text-lg">What's inside</h2>
      {leftOut && <p className="mt-1 text-sm text-amber-900" data-testid="left-out">{leftOut}</p>}
      {!open && (
        <ul className="mt-2 space-y-2" data-testid="inside-list">
          {rows.map((r) => (
            <li key={r.key} className={`flex items-center gap-3 rounded-xl border p-2 ${r.notes.some((n) => n.warn) ? "border-amber-400 bg-amber-50" : "border-[#e2d8c3] bg-white"}`} data-testid="inside-row">
              {r.imageUrl ? (
                <LoadingImg {...sizedImage(r.imageUrl, "44px", 160)} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-lg bg-white object-cover" data-testid="inside-photo" />
              ) : (
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#efe7d6] font-display text-lg text-[#6b5a3a]">{(r.name.trim()[0] ?? "?").toUpperCase()}</span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-medium leading-snug">{r.name}</span>
                <span className="block text-xs text-muted-foreground" data-testid="inside-amount">{r.amount}</span>
                {r.notes.map((n) => <span key={n.text} className={`block text-xs ${n.warn ? "font-semibold text-amber-900" : "text-muted-foreground"}`} data-testid="inside-note">{n.text}</span>)}
              </span>
              {r.lineTotal != null && <span className="shrink-0 text-sm font-semibold tabular-nums" data-testid="inside-price">{ksh(r.lineTotal)}</span>}
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={panelId} data-testid="change-items"
        className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center rounded-full border border-forest bg-transparent px-5 text-sm font-semibold text-forest hover:bg-secondary">
        {open ? "Done changing items" : "Change or swap items"}
      </button>
      <div id={panelId}>{open && <div className="mt-3">{children}</div>}</div>
    </div>
  );
}
