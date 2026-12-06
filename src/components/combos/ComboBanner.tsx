import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useOptionalCart } from "@/contexts/CartContext";
import { endsText, fmtKes, layoutForWidth, packLabel, bannerHeadline, type ComboCard, type ComboItemPreview } from "@/lib/combos";
import { buttonTextOf, resolveLook, type ComboLook, type LookDevice } from "@/lib/comboLook";

interface Props {
  card: ComboCard;
  /** Overrides the card's own preview (the combo page builds it from its items when the store sent none). */
  items?: ComboItemPreview[];
  /** "card": in a list. "header": top of the combo page. "preview": the staff screen's look-alike (nothing is clickable). */
  variant?: "card" | "header" | "preview";
  /** Kept for older callers; the banner now decides phone or wide by its own width. */
  listOpen?: boolean;
  className?: string;
  /** The staff editor's look, before saving: only its band colour is used, and only when custom. */
  look?: ComboLook;
  /** Kept for older callers; ignored. */
  device?: LookDevice;
}

const GREEN = "#174d33";
const GREEN_DARK = "#123f29";
const YELLOW = "#f5c842";
const YELLOW_TEXT = "#3b2a05";
const CLAY = "#9b3a22";

/** The banner's own width, measured; 0 until known (drawn as a phone). */
export function useOwnWidth<T extends HTMLElement>(ref: React.RefObject<T | null>): number {
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(el.getBoundingClientRect().width || el.clientWidth || 0);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const cw = entries[0]?.contentRect?.width;
      setW(cw != null && cw > 0 ? cw : el.getBoundingClientRect().width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

/** The band colour staff chose, only when they made a custom look; else the shop green. */
function bandColour(c: ComboCard, look?: ComboLook): string {
  const l = look ?? (c.bannerLook ? resolveLook(c) : null);
  return l && !l.preset ? l.colors.bg : GREEN;
}

function ProductCard({ it }: { it: ComboItemPreview }) {
  const pack = it.packName ? (it.quantity > 1 ? `${it.quantity} × ${it.packName}` : it.packName) : it.quantity > 1 ? `${it.quantity} ×` : "";
  return (
    <li className="flex w-36 shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-white text-[#17241c] shadow-sm" data-testid="banner-product">
      <div className="aspect-square w-full bg-[#e8e4da]">
        {it.imageUrl ? (
          <img src={it.imageUrl} alt={it.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <div role="img" aria-label={it.name} data-testid="photo-initial" className="flex h-full w-full items-center justify-center font-display text-3xl text-[#6b6a60]">{(it.name.trim()[0] ?? "?").toUpperCase()}</div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-2.5">
        <p className="line-clamp-2 break-words text-sm font-semibold leading-tight">{it.name}</p>
        {pack && <p className="text-xs text-[#5b6259]">{pack}</p>}
        {it.unitPrice != null && <p className="text-sm font-semibold" style={{ color: CLAY }}>{fmtKes(it.unitPrice)}</p>}
        {(it.replacementCount ?? 0) > 0 && (
          <span className="mt-1 w-fit rounded-full bg-[#e8f1ea] px-2 py-0.5 text-xs font-semibold text-[#1f6b45]">
            {it.replacementCount === 1 ? "1 other choice" : `${it.replacementCount} other choices`}
          </span>
        )}
      </div>
    </li>
  );
}

/** A combo as a shop banner: green band with the words on the left and its products, then the whole box, on the right. */
export function ComboBanner({ card: c, items, variant = "card", className = "", look }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const width = useOwnWidth(rootRef);
  const layout = layoutForWidth(width);
  const wide = layout === "wide";
  const cart = useOptionalCart();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const inside = items ?? c.itemsPreview ?? [];
  const headline = bannerHeadline(c);
  const ribbon = c.badgeText && c.badgeText.trim() ? c.badgeText.trim() : "Combo deal";
  const kind = c.kind && c.kind.trim() ? c.kind.trim() : null;
  const line = `${kind ? `For ${kind} · ` : ""}${inside.length} ${inside.length === 1 ? "product" : "products"}${inside.some((i) => (i.replacementCount ?? 0) > 0) ? " · swap any for one you prefer" : ""}`;
  const ends = endsText(c.endsAt);
  const href = `/combos/${c.slug}`;
  const inert = variant === "preview";
  const header = variant === "header";
  const sellable = c.price != null && c.inStock;
  const buttonWords = (c.buttonText ?? "").trim() ? buttonTextOf(c) : "See this combo";
  const band = bandColour(c, look);
  const Title = header ? "h1" : "h3";

  async function addBox() {
    if (!cart || adding) return;
    setAdding(true);
    const out = await cart.addCombo(c.slug);
    setAdding(false);
    if (out.ok) {
      setAdded(true);
      toast.success(`${c.name} is in your cart.`);
    } else {
      toast.error(out.message ?? "Could not add this combo.");
    }
  }

  const seeBtnClass = "inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-bold shadow-md transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2";
  const seeBtn = !header && (inert ? (
    <span className={seeBtnClass} style={{ background: YELLOW, color: YELLOW_TEXT }} data-testid="banner-button">{buttonWords} <span aria-hidden="true" className="ml-1">→</span></span>
  ) : (
    <Link to={href} className={seeBtnClass} style={{ background: YELLOW, color: YELLOW_TEXT }} data-testid="banner-button">{buttonWords} <span aria-hidden="true" className="ml-1">→</span></Link>
  ));

  const words = (
    <div className={`flex min-w-0 flex-col items-start gap-3 ${wide ? "w-[38%] shrink-0 p-8" : "p-5 pb-3"}`}>
      <span className="relative inline-block py-1 pl-3 pr-5 text-sm font-bold" style={{ background: YELLOW, color: YELLOW_TEXT, clipPath: "polygon(0 0, 100% 0, calc(100% - 10px) 50%, 100% 100%, 0 100%)" }} data-testid="banner-badge">
        {ribbon}
      </span>
      <Title className={`font-display font-semibold leading-tight text-white ${wide ? "text-4xl" : "text-2xl"}`} data-testid="banner-headline">{headline}</Title>
      {c.tagline && <p className="text-sm text-white/80">{c.tagline}</p>}
      <p className="text-sm text-white/80">{line}</p>
      {c.price != null && (c.saving ?? 0) > 0 && (
        <p className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white px-3 py-1 text-sm font-bold" style={{ color: CLAY }} data-testid="banner-save">Save {fmtKes(c.saving)}</span>
          {ends && <span className="text-sm text-white/80" data-testid="banner-ends">{ends}</span>}
        </p>
      )}
      {!(c.price != null && (c.saving ?? 0) > 0) && ends && <p className="text-sm text-white/80" data-testid="banner-ends">{ends}</p>}
      {wide && seeBtn}
    </div>
  );

  const box = (
    <div className={`flex shrink-0 flex-col justify-between gap-2 rounded-2xl p-4 text-white ${wide ? "w-44 self-stretch" : "w-full"}`} style={{ background: CLAY }} data-testid="banner-box">
      <div>
        <p className="font-display text-lg font-semibold">Whole box</p>
        {c.price != null ? (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className="font-display text-2xl font-bold" style={{ color: YELLOW }}>{fmtKes(c.price)}</span>
            {c.startingNormalTotal != null && c.startingNormalTotal > c.price && (
              <span className="text-sm line-through opacity-80"><span className="sr-only">Normally </span>{fmtKes(c.startingNormalTotal)}</span>
            )}
          </p>
        ) : inert ? null : (
          <p className="mt-1 text-sm opacity-90">Not available right now.</p>
        )}
      </div>
      {sellable && (
        <button
          type="button"
          onClick={addBox}
          disabled={inert || !cart || adding}
          aria-label={`Add the box: ${c.name}`}
          className="rounded-full bg-white px-4 py-2 text-sm font-bold transition hover:brightness-95 disabled:opacity-70"
          style={{ color: CLAY }}
          data-testid="banner-add"
        >
          {adding ? "Adding…" : added ? "Added" : "Add the box"}
        </button>
      )}
    </div>
  );

  const railRef = useRef<HTMLUListElement>(null);
  const nudge = (dir: -1 | 1) => railRef.current?.scrollBy?.({ left: dir * 300, behavior: "smooth" });
  const arrowClass = "absolute top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#174d33] shadow hover:bg-white";
  const rail = (
    <div className={`relative min-w-0 ${wide ? "flex flex-1" : ""}`}>
    {wide && inside.length > 2 && <button type="button" aria-label="Previous products" onClick={() => nudge(-1)} className={`${arrowClass} left-1`}><span aria-hidden="true">‹</span></button>}
    {wide && inside.length > 2 && <button type="button" aria-label="Next products" onClick={() => nudge(1)} className={`${arrowClass} right-1`}><span aria-hidden="true">›</span></button>}
    <ul ref={railRef} aria-label={`Products in ${c.name}`} className={`flex min-w-0 flex-1 snap-x gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${wide ? "flex-1 items-stretch p-6 pl-0" : "px-5"}`} data-testid="banner-products">
      {inside.map((it, i) => <ProductCard key={`${it.productId ?? it.name}-${i}`} it={it} />)}
      {wide && <li className="flex shrink-0 snap-start">{box}</li>}
    </ul>
    </div>
  );

  return (
    <article
      ref={rootRef}
      aria-label={headline}
      data-layout={layout}
      data-device={layout}
      className={`relative overflow-hidden rounded-3xl text-white shadow-[0_18px_40px_-18px_oklch(0.2_0.03_60/0.55)] ${wide ? "flex items-stretch" : "flex flex-col"} ${className}`}
      style={{ background: `linear-gradient(135deg, ${band}, ${band === GREEN ? GREEN_DARK : band})`, fontFamily: "Karla, system-ui, sans-serif" }}
    >
      {words}
      {inside.length > 0 || wide ? rail : null}
      {!wide && (
        <div className="flex flex-col gap-3 p-5 pt-3">
          {box}
          {seeBtn && <div className="flex flex-col [&>*]:w-full">{seeBtn}</div>}
        </div>
      )}
    </article>
  );
}
