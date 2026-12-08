import { useEffect, useRef, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { ComboSheet } from "@/components/combos/ComboSheet";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { comboShareUrl, fmtPercent, kesPlain, whatsappShareUrl, type ComboCard, type ComboItemPreview } from "@/lib/combos";

function isPhone(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 767px)").matches;
}

/** The Share button for a combo page: the phone's own share when there is one, else a sheet with WhatsApp and Copy link. */
export function ComboShareButton({ card, items }: { card: ComboCard; items: ReadonlyArray<Pick<ComboItemPreview, "name" | "imageUrl">> }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const url = comboShareUrl(typeof window !== "undefined" ? window.location.origin : "", card.slug);
  const from = card.fromValue ?? card.startingNormalTotal ?? card.price ?? null;
  const pct = card.percent && card.percent > 0 ? `${fmtPercent(card.percent)} off${from != null ? `, from ${kesPlain(from)}` : ""}` : from != null ? `From ${kesPlain(from)}` : "";

  async function onShare() {
    if (isPhone() && typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: card.name, text: card.name, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        // anything else: fall through to the sheet
      }
    }
    setOpen(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const el = document.getElementById("combo-share-link") as HTMLInputElement | null;
      el?.select();
      try { document.execCommand("copy"); } catch { /* the link is selected for the customer to copy */ }
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2500);
  }

  return (
    <>
      <button type="button" onClick={() => void onShare()} data-testid="share-button"
        className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#174d33] shadow-sm hover:bg-[#f3efe4]">
        <Share2 className="h-4 w-4" /> Share
      </button>
      {open && (
        <ComboSheet title="Share this combo" onClose={() => setOpen(false)}>
          <div className="flex items-center gap-3 rounded-2xl bg-white p-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-secondary"><ComboPicture card={card} items={items} /></div>
            <div className="min-w-0">
              <p className="truncate font-display font-semibold">{card.name}</p>
              {pct && <p className="text-sm text-muted-foreground">{pct}</p>}
            </div>
          </div>
          <label htmlFor="combo-share-link" className="mt-4 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">Link to this combo</label>
          <input id="combo-share-link" readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm" />
          <a href={whatsappShareUrl(card.name, url)} target="_blank" rel="noopener noreferrer" data-testid="share-whatsapp"
            className="mt-4 flex w-full items-center justify-center rounded-full bg-[#1fa855] px-5 py-3 text-sm font-semibold text-white hover:brightness-105">
            Share on WhatsApp
          </a>
          <button type="button" onClick={() => void copy()} data-testid="share-copy"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-full border border-border bg-white px-5 py-3 text-sm font-semibold">
            <Copy className="h-4 w-4" /> {copied ? "Link copied" : "Copy link"}
          </button>
          <p className="mt-3 text-center text-xs text-muted-foreground">Anyone with the link lands on this combo.</p>
        </ComboSheet>
      )}
    </>
  );
}
