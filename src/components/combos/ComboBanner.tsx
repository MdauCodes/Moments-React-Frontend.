import { NewPill } from "@/components/combos/NewPill";
import { savingText } from "@/lib/comboSaving";
import { swapHeadline } from "@/lib/comboSwapRules";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useOptionalCart } from "@/contexts/CartContext";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { sizedImage } from "@/lib/cloudinaryImage";
import { endsText, fmtKes, fmtPercent, kesPlain, layoutForWidth, packLabel, bannerHeadline, type ComboCard, type ComboItemPreview } from "@/lib/combos";
import {
  alignFor, autoTextColor, backgroundCss, backgroundStops, buttonTextOf, contrastRatio, ensureLookFonts, fontWeightFor, FONTS, luminance,
  resolveLook, sizePx, withAlpha, type ComboLook, type LookDevice,
} from "@/lib/comboLook";

interface Props {
  card: ComboCard;
  /** Overrides the card's own preview (the combo page builds it from its items when the store sent none). */
  items?: ComboItemPreview[];
  /** "card": in a list. "header": top of the combo page. "preview": the staff screen's look-alike (nothing is clickable). */
  variant?: "card" | "header" | "preview";
  /** Kept for older callers; the banner now decides phone or wide by its own width. */
  listOpen?: boolean;
  className?: string;
  /** The staff editor's look, before saving; else the combo's own saved look or quick style. */
  look?: ComboLook;
  /** Kept for older callers; ignored. */
  device?: LookDevice;
  /** Phone width only: leave out the "Whole box" price panel, because the page shows its own price block right below. */
  hidePhoneBox?: boolean;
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

interface Theme {
  /** True when drawn from a look (staff's colours); false is the shop green. */
  fromLook: boolean;
  background: string;
  shade: string | null;
  headline: string;
  body: string;
  badgeBg: string; badgeText: string;
  chipBg: string; chipText: string;
  btnBg: string; btnText: string;
  boxBg: string; boxText: string; boxPrice: string; boxBtnBg: string; boxBtnText: string;
  cardPrice: string;
  arrow: string;
  headFont: string | undefined; bodyFont: string;
  headWeight: number | undefined; caps: boolean;
  headPx: number | undefined; linePx: number | undefined; badgePx: number | undefined; pricePx: number | undefined; btnPx: number | undefined;
  align: "left" | "center";
}

const GREEN_THEME: Theme = {
  fromLook: false, background: `linear-gradient(135deg, ${GREEN}, ${GREEN_DARK})`, shade: null,
  headline: "#ffffff", body: "rgba(255,255,255,0.8)", badgeBg: YELLOW, badgeText: YELLOW_TEXT, chipBg: "#ffffff", chipText: CLAY,
  btnBg: YELLOW, btnText: YELLOW_TEXT, boxBg: CLAY, boxText: "#ffffff", boxPrice: YELLOW, boxBtnBg: "#ffffff", boxBtnText: CLAY,
  cardPrice: CLAY, arrow: GREEN, headFont: undefined, bodyFont: "Karla, system-ui, sans-serif", headWeight: undefined, caps: false,
  headPx: undefined, linePx: undefined, badgePx: undefined, pricePx: undefined, btnPx: undefined, align: "left",
};

/** Words colour that reads on every given background: the chosen one when it does, else near black or white. */
function readable(fg: string, bgs: readonly string[], big = false): string {
  const need = big ? 3 : 4.5;
  return bgs.every((b) => contrastRatio(fg, b) >= need) ? fg : autoTextColor(bgs);
}

/** Every colour, font and size of the banner, from the look staff chose (or the combo's saved look or quick style). Null: shop green. */
export function lookOf(c: ComboCard, look?: ComboLook): ComboLook | null {
  return look ?? (c.bannerLook || c.bannerStyle ? resolveLook(c) : null);
}

export function themeFor(l: ComboLook | null, device: LookDevice): Theme {
  if (!l) return GREEN_THEME;
  const k = l.colors;
  const stops = backgroundStops(k);
  const dark = luminance(k.bg) <= 0.45;
  const headline = readable(k.headline, stops, true);
  const body = readable(k.body, stops);
  const btnText = readable(k.buttonText, [k.button]);
  const boxBg = k.button;
  const boxText = btnText;
  const white = "#FFFFFF";
  return {
    fromLook: true,
    background: backgroundCss(k),
    shade: l.shade === "none" ? null : withAlpha(dark ? "#000000" : "#FFFFFF", l.shade === "strong" ? 0.3 : 0.14),
    headline, body,
    badgeBg: k.accent, badgeText: autoTextColor([k.accent]),
    chipBg: k.accent, chipText: autoTextColor([k.accent]),
    btnBg: k.button, btnText,
    boxBg, boxText, boxPrice: boxText, boxBtnBg: boxText, boxBtnText: boxBg,
    cardPrice: contrastRatio(k.accent, white) >= 4.5 ? k.accent : "#17241c",
    arrow: "#17241c",
    headFont: FONTS[l.fonts.headline].family, bodyFont: FONTS[l.fonts.body].family,
    headWeight: fontWeightFor(l.fonts.headline, l.headlineWeight), caps: l.headlineCaps,
    headPx: sizePx(l, "headline", device), linePx: sizePx(l, "line", device), badgePx: sizePx(l, "badge", device),
    pricePx: sizePx(l, "price", device), btnPx: sizePx(l, "button", device),
    align: alignFor(l, device),
  };
}

function ProductCard({ it, priceColor }: { it: ComboItemPreview; priceColor: string }) {
  const pack = it.packName ? (it.quantity > 1 ? `${it.quantity} × ${it.packName}` : it.packName) : it.quantity > 1 ? `${it.quantity} ×` : "";
  return (
    <li className="flex w-36 shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-white text-[#17241c] shadow-sm" data-testid="banner-product">
      <div className="relative aspect-square w-full shrink-0 overflow-hidden bg-[#e8e4da]">
        {it.imageUrl ? (
          <img {...sizedImage(it.imageUrl, "144px", 360)} alt={it.name} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div role="img" aria-label={it.name} data-testid="photo-initial" className="flex h-full w-full items-center justify-center font-display text-3xl text-[#6b6a60]">{(it.name.trim()[0] ?? "?").toUpperCase()}</div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-0.5 p-2.5">
        <p className="line-clamp-2 break-words text-sm font-semibold leading-tight">{it.name}</p>
        {pack && <p className="text-xs text-[#5b6259]">{pack}</p>}
        {it.unitPrice != null && <p className="mt-auto text-sm font-semibold" style={{ color: priceColor }}>{fmtKes(it.unitPrice)}</p>}
        {(it.replacementCount ?? 0) > 0 && (
          <span className="mt-1 w-fit rounded-full bg-[#e8f1ea] px-2 py-0.5 text-xs font-semibold text-[#1f6b45]">
            {it.replacementCount === 1 ? "1 other choice" : `${it.replacementCount} other choices`}
          </span>
        )}
      </div>
    </li>
  );
}

/** A combo as a shop banner: a coloured band (the combo's look, else shop green) with the words on the left, its products, then the whole box on the right. */
export function ComboBanner({ card: c, items, variant = "card", className = "", look, hidePhoneBox = false }: Props) {
  const rootRef = useRef<HTMLElement>(null);
  const width = useOwnWidth(rootRef);
  const layout = layoutForWidth(width);
  const wide = layout === "wide";
  const cart = useOptionalCart();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);

  const resolved = lookOf(c, look);
  const t = themeFor(resolved, wide ? "wide" : "phone");
  useEffect(() => { if (resolved) ensureLookFonts(resolved); }, [resolved]);

  const inside = items ?? c.itemsPreview ?? [];
  const headline = bannerHeadline(c);
  const ribbon = c.badgeText && c.badgeText.trim() ? c.badgeText.trim() : "Combo deal";
  const kind = c.kind && c.kind.trim() ? c.kind.trim() : null;
  const line = `${kind ? `For ${kind} · ` : ""}${inside.length} ${inside.length === 1 ? "product" : "products"}${inside.some((i) => (i.replacementCount ?? 0) > 0) ? " · swap any for one you prefer" : ""}`;
  const ends = endsText(c.endsAt);
  const href = `/combos/${c.slug}`;
  const inert = variant === "preview";
  const header = variant === "header";
  const sellable = c.price != null && c.inStock && !c.editable;
  const buttonWords = (c.buttonText ?? "").trim() ? buttonTextOf(c) : "See this combo";
  const Title = header ? "h1" : "h3";
  const center = t.align === "center";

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
  const seeStyle = { background: t.btnBg, color: t.btnText, fontSize: t.btnPx, fontFamily: t.fromLook ? t.bodyFont : undefined };
  const seeBtn = !header && (inert ? (
    <span className={seeBtnClass} style={seeStyle} data-testid="banner-button">{buttonWords} <span aria-hidden="true" className="ml-1">→</span></span>
  ) : (
    <Link to={href} className={seeBtnClass} style={seeStyle} data-testid="banner-button">{buttonWords} <span aria-hidden="true" className="ml-1">→</span></Link>
  ));

  const sub = { color: t.body, fontSize: t.linePx };
  const words = (
    <div
      className={`flex min-w-0 flex-col gap-3 ${center ? "items-center text-center" : "items-start"} ${wide ? "w-[34%] shrink-0 p-6 lg:p-8" : "p-5 pb-3"}`}
      style={t.shade ? { backgroundImage: `linear-gradient(${t.shade}, ${t.shade})` } : undefined}
    >
      <div className={`flex flex-wrap items-center gap-2 ${center ? "justify-center" : ""}`}>
        <span className="relative inline-block py-1 pl-3 pr-5 text-sm font-bold" style={{ background: t.badgeBg, color: t.badgeText, fontSize: t.badgePx, clipPath: "polygon(0 0, 100% 0, calc(100% - 10px) 50%, 100% 100%, 0 100%)" }} data-testid="banner-badge">
          {ribbon}
        </span>
        <NewPill since={c.newSince} />
      </div>
      <div className={`flex min-w-0 items-center gap-3 ${center ? "justify-center" : ""}`}>
        {wide && (c.pictureUrl || inside.length > 0) && (
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl" data-testid="banner-picture">
            <ComboPicture card={c} items={inside} />
          </div>
        )}
      <Title
        className={`${t.headFont ? "" : "font-display font-semibold"} leading-tight ${t.headPx ? "" : wide ? "text-4xl" : "text-2xl"}`}
        style={{ color: t.headline, fontFamily: t.headFont, fontWeight: t.headWeight, fontSize: t.headPx, textTransform: t.caps ? "uppercase" : undefined }}
        data-testid="banner-headline"
      >{headline}</Title>
      </div>
      {c.tagline && <p className="text-sm" style={sub}>{c.tagline}</p>}
      <p className="text-sm" style={sub}>{line}</p>
      {!header && inside.length > 0 && (inert ? (
        <span className="text-sm font-semibold underline underline-offset-4" style={{ color: t.headline }} data-testid="banner-inside-link">See what's inside</span>
      ) : (
        <Link to={`${href}#inside`} className="text-sm font-semibold underline underline-offset-4" style={{ color: t.headline }} data-testid="banner-inside-link">See what's inside</Link>
      ))}
      {c.editable && (
        <p className={`flex flex-wrap items-center gap-2 ${center ? "justify-center" : ""}`}>
          {(c.percent ?? 0) > 0 && <span className="rounded-full px-3 py-1 text-sm font-bold" style={{ background: t.chipBg, color: t.chipText }} data-testid="banner-percent">{fmtPercent(c.percent)} off</span>}
          {c.fromValue != null && <span className="rounded-full px-3 py-1 text-sm font-bold" style={{ background: t.chipBg, color: t.chipText }} data-testid="banner-from-chip">From {kesPlain(c.fromValue)}</span>}
        </p>
      )}
      {!c.editable && c.price != null && (c.saving ?? 0) > 0 && (
        <p className={`flex flex-wrap items-center gap-2 ${center ? "justify-center" : ""}`}>
          <span className="rounded-full px-3 py-1 text-sm font-bold" style={{ background: t.chipBg, color: t.chipText }} data-testid="banner-save">{savingText({ price: c.price, saving: c.saving, percent: c.percent })}</span>
          {ends && <span className="text-sm" style={sub} data-testid="banner-ends">{ends}</span>}
        </p>
      )}
      {!c.editable && !(c.price != null && (c.saving ?? 0) > 0) && ends && <p className="text-sm" style={sub} data-testid="banner-ends">{ends}</p>}
      {wide && seeBtn}
    </div>
  );

  const box = (
    <div className={`flex shrink-0 flex-col justify-between gap-2 rounded-2xl p-4 ${wide ? "w-40 self-stretch lg:w-44" : "w-full"}`} style={{ background: t.boxBg, color: t.boxText }} data-testid="banner-box">
      <div>
        <p className={`text-lg ${t.fromLook ? "font-bold" : "font-display font-semibold"}`}>Whole box</p>
        {c.editable && c.fromValue != null ? (
          <p className="mt-1" data-testid="banner-from">
            <span className={`text-2xl font-bold ${t.fromLook ? "" : "font-display"}`} style={{ color: t.boxPrice }}>From {kesPlain(c.fromValue)}</span>
          </p>
        ) : c.price != null ? (
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            <span className={`text-2xl font-bold ${t.fromLook ? "" : "font-display"}`} style={{ color: t.boxPrice }}>{fmtKes(c.price)}</span>
            {c.startingNormalTotal != null && c.startingNormalTotal > c.price && (
              <span className="text-sm line-through opacity-80"><span className="sr-only">Normally </span>{fmtKes(c.startingNormalTotal)}</span>
            )}
          </p>
        ) : inert ? null : (
          <p className="mt-1 text-sm opacity-90">Not available right now.</p>
        )}
        {c.editable && c.fromValue != null && (
          <ul className="mt-2 space-y-0.5 text-sm" data-testid="banner-box-facts">
            <li>{inside.length} {inside.length === 1 ? "product" : "products"}</li>
            {(c.percent ?? 0) > 0 && <li className="font-semibold">{fmtPercent(c.percent)} off</li>}
            <li>Change anything you like</li>
            {swapHeadline(c.swapBrands, c.swapSlots) && <li data-testid="banner-swaps">{swapHeadline(c.swapBrands, c.swapSlots)}</li>}
          </ul>
        )}
        {!c.editable && c.price != null && (
          <ul className="mt-2 space-y-0.5 text-sm" data-testid="banner-box-facts">
            <li>{inside.length} {inside.length === 1 ? "product" : "products"}</li>
            {(c.saving ?? 0) > 0 && <li className="font-semibold">{savingText({ price: c.price, saving: c.saving, percent: c.percent })}</li>}
            {(swapHeadline(c.swapBrands, c.swapSlots) ?? (inside.some((i) => (i.replacementCount ?? 0) > 0) ? "Swap a product" : null)) && (
              <li data-testid="banner-swaps">{swapHeadline(c.swapBrands, c.swapSlots) ?? "Swap a product"}</li>
            )}
          </ul>
        )}
      </div>
      {sellable && !header && (
        <button
          type="button"
          onClick={addBox}
          disabled={inert || !cart || adding}
          aria-label={`Add the box: ${c.name}`}
          className="rounded-full px-4 py-2 text-sm font-bold transition hover:brightness-95 disabled:opacity-70"
          style={{ background: t.boxBtnBg, color: t.boxBtnText }}
          data-testid="banner-add"
        >
          {adding ? "Adding…" : added ? "Added" : "Add the box"}
        </button>
      )}
    </div>
  );

  const railRef = useRef<HTMLUListElement>(null);
  const nudge = (dir: -1 | 1) => railRef.current?.scrollBy?.({ left: dir * 300, behavior: "smooth" });
  const arrowClass = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/90 shadow hover:bg-white";
  const arrows = wide && inside.length > 2;
  const [atEnd, setAtEnd] = useState(false);
  const onRailScroll = (e: React.UIEvent<HTMLUListElement>) => {
    const el = e.currentTarget;
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  };
  // A soft fade on the right edge says "scroll for more" instead of a card cut mid-text.
  const fade = arrows && !atEnd ? { maskImage: "linear-gradient(to right, black calc(100% - 36px), transparent)", WebkitMaskImage: "linear-gradient(to right, black calc(100% - 36px), transparent)" } : undefined;
  // On wide screens the whole box is its own column beside the scrolling products; the arrows sit in their own gutters, never over a card.
  const rail = (
    <div className={`flex min-w-0 items-center gap-1 ${wide ? "flex-1 py-6" : ""}`}>
      {arrows && <button type="button" aria-label="Previous products" onClick={() => nudge(-1)} className={arrowClass} style={{ color: t.arrow }}><span aria-hidden="true">‹</span></button>}
      <ul ref={railRef} onScroll={onRailScroll} style={fade} aria-label={`Products in ${c.name}`} className={`flex min-w-0 flex-1 snap-x gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${wide ? "items-stretch" : "px-5"}`} data-testid="banner-products">
        {inside.map((it, i) => <ProductCard key={`${it.productId ?? it.name}-${i}`} it={it} priceColor={t.cardPrice} />)}
      </ul>
      {arrows && <button type="button" aria-label="Next products" onClick={() => nudge(1)} className={arrowClass} style={{ color: t.arrow }}><span aria-hidden="true">›</span></button>}
    </div>
  );

  return (
    <article
      ref={rootRef}
      aria-label={headline}
      data-layout={layout}
      data-device={layout}
      data-look={resolved ? (resolved.preset ?? "custom") : "green"}
      className={`relative overflow-hidden rounded-3xl shadow-[0_18px_40px_-18px_oklch(0.2_0.03_60/0.55)] ${wide ? "flex items-stretch" : "flex flex-col"} ${className}`}
      style={{ background: t.background, color: t.headline, fontFamily: t.bodyFont }}
    >
      {words}
      {inside.length > 0 || wide ? rail : null}
      {wide && <div className={`flex shrink-0 pl-3 pr-6 ${header ? "pb-6 pt-16" : "py-6"}`}>{box}</div>}
      {!wide && (hidePhoneBox ? (
        seeBtn ? <div className="flex flex-col p-5 pt-3 [&>*]:w-full">{seeBtn}</div> : <div className="h-3" aria-hidden="true" />
      ) : (
        <div className="flex flex-col gap-3 p-5 pt-3">
          {box}
          {seeBtn && <div className="flex flex-col [&>*]:w-full">{seeBtn}</div>}
        </div>
      ))}
    </article>
  );
}
