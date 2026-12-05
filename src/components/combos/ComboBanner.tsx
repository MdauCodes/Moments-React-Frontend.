import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Link } from "react-router-dom";
import { ComboInsideList } from "@/components/combos/ComboInsideList";
import {
  SIZE_LABEL, bannerBadge, bannerHeadline, cardUnavailableText, fmtKes, type ComboCard, type ComboItemPreview,
} from "@/lib/combos";
import {
  FONTS, HEADLINE_LINES, MIN_HEADLINE_PX, alignFor, buttonTextOf, ensureLookFonts, fontWeightFor, lookParts, resolveLook, sizePx,
  type ComboLook, type LookDevice,
} from "@/lib/comboLook";

interface Props {
  card: ComboCard;
  /** Overrides the card's own preview (the combo page builds it from its items when the store sent none). */
  items?: ComboItemPreview[];
  /** "card": in a list, with the button. "header": the top of the combo page, no link. "preview": the staff screen's look-alike. */
  variant?: "card" | "header" | "preview";
  /** The combo page opens the list straight away. */
  listOpen?: boolean;
  className?: string;
  /** The look to draw instead of the card's own (the staff editor, before saving). */
  look?: ComboLook;
  /** Draw as on a phone or a wider screen; left out, the shop's own screen width decides. */
  device?: LookDevice;
}

const PHONE_QUERY = "(max-width: 639px)";

function usePhoneScreen(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(PHONE_QUERY);
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return phone;
}

/** Loads the banner's fonts once it comes near the screen, so a page only fetches fonts for banners people see. */
function useFontsWhenNear(ref: RefObject<HTMLElement | null>, look: ComboLook) {
  const key = `${look.fonts.headline}|${look.fonts.body}|${look.headlineWeight}`;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      ensureLookFonts(look);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        ensureLookFonts(look);
        io.disconnect();
      }
    }, { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * The headline's size: the largest staff chose, shrunk a pixel at a time until it fits its lines and no word sticks out,
 * never below a size that still reads on a phone.
 */
function useFittedSize(ref: RefObject<HTMLElement | null>, max: number, min: number, lineHeight: number, deps: unknown[]) {
  const [size, setSize] = useState(max);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let s = max;
      el.style.fontSize = `${s}px`;
      if (!(el.clientWidth > 0)) { setSize(max); return; }
      const tooBig = () => el.scrollHeight > s * lineHeight * HEADLINE_LINES + 2 || el.scrollWidth > el.clientWidth + 1;
      while (s > min && tooBig()) {
        s -= 1;
        el.style.fontSize = `${s}px`;
      }
      setSize(s);
    };
    fit();
    // Fonts arrive later than the first paint; measure again once they are in.
    const fonts = typeof document !== "undefined" ? (document as Document & { fonts?: FontFaceSet }).fonts : undefined;
    let alive = true;
    fonts?.ready?.then(() => { if (alive) fit(); }).catch(() => {});
    if (typeof ResizeObserver === "undefined") return () => { alive = false; };
    let last = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== last) { last = el.clientWidth; fit(); }
    });
    ro.observe(el);
    return () => { alive = false; ro.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [max, min, lineHeight, ...deps]);
  return size;
}

/** A combo as a shop banner: big picture, bold headline, saving badge, prices, chips, what is inside. Colours, fonts and sizes come from its look. */
export function ComboBanner({ card: c, items, variant = "card", listOpen, className = "", look: lookProp, device: deviceProp }: Props) {
  const look = lookProp ?? resolveLook(c);
  const phoneScreen = usePhoneScreen();
  const device: LookDevice = deviceProp ?? (phoneScreen ? "phone" : "wide");
  const parts = lookParts(look);
  const header = variant === "header";
  const preview = variant === "preview";
  const big = header && device === "wide";
  const headline = bannerHeadline(c);
  const badge = c.price != null || preview ? bannerBadge(c) : null;
  const inside = items ?? c.itemsPreview ?? [];
  const href = `/combos/${c.slug}`;
  const unavailable = preview ? null : c.price == null ? cardUnavailableText(c) ?? "Not available right now." : !c.inStock ? cardUnavailableText(c) : null;
  const Title = header ? "h1" : "h3";
  const centre = alignFor(look, device) === "center";
  const buttonWords = buttonTextOf(c);

  const rootRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useFontsWhenNear(rootRef, look);

  const hFont = FONTS[look.fonts.headline];
  const bodyFamily = FONTS[look.fonts.body].family;
  const maxHeadline = sizePx(look, "headline", device, big);
  const minHeadline = Math.min(maxHeadline, MIN_HEADLINE_PX[device]);
  const headlineSize = useFittedSize(titleRef, maxHeadline, minHeadline, hFont.lineHeight, [headline, look.fonts.headline, look.headlineWeight, look.headlineCaps]);

  const headlineStyle: CSSProperties = {
    fontFamily: hFont.family,
    fontWeight: fontWeightFor(look.fonts.headline, look.headlineWeight),
    fontSize: headlineSize,
    lineHeight: hFont.lineHeight,
    color: look.colors.headline,
    overflowWrap: "anywhere",
    // Serif faces read best a touch tight; the sans and poster faces keep their own spacing.
    letterSpacing: look.headlineCaps ? "0.02em" : look.fonts.headline === "fraunces" || look.fonts.headline === "playfair" ? "-0.01em" : undefined,
    ...(look.headlineCaps ? { textTransform: "uppercase" } : {}),
  };
  const priceStyle: CSSProperties = { ...parts.price, fontFamily: hFont.family, fontWeight: fontWeightFor(look.fonts.headline, 800), fontSize: sizePx(look, "price", device, big), lineHeight: 1.1 };
  const buttonStyle: CSSProperties = { ...parts.button, fontFamily: bodyFamily, fontSize: sizePx(look, "button", device), fontWeight: 700 };
  const pictureClass = big ? "aspect-[4/3] lg:h-full lg:aspect-auto" : header ? "aspect-[4/3]" : "aspect-[16/10]";
  // With a shade, the picture fades into the background and the words tuck up over its foot.
  const shaded = !!c.pictureUrl && look.shade !== "none" && !(header && device === "wide");
  const overlap = shaded ? (look.shade === "strong" ? -40 : -18) : 0;
  const fadeFrom = look.shade === "strong" ? "50%" : "70%";

  return (
    <article
      ref={rootRef}
      className={`relative flex flex-col overflow-hidden rounded-3xl shadow-[0_18px_40px_-18px_oklch(0.2_0.03_60/0.55)] ${big ? "lg:flex-row" : ""} ${className}`}
      style={{ ...parts.root, fontFamily: bodyFamily }}
      aria-label={headline}
      data-banner-style={look.preset ?? "CUSTOM"}
      data-device={device}
    >
      <div className={`relative ${big ? "lg:w-1/2" : ""}`}>
        {c.pictureUrl ? (
          <img src={c.pictureUrl} alt={c.name} loading={header ? "eager" : "lazy"} className={`w-full object-cover ${pictureClass}`} />
        ) : (
          <div className={`flex w-full items-center justify-center ${pictureClass}`} style={parts.panel} aria-hidden="true">
            <span style={{ fontFamily: hFont.family, fontWeight: fontWeightFor(look.fonts.headline, 700), fontSize: 60, opacity: 0.4 }}>
              {c.percent ? `-${Math.round(c.percent)}%` : "Combo"}
            </span>
          </div>
        )}
        {shaded && (
          <div aria-hidden="true" data-testid="banner-shade" className="pointer-events-none absolute inset-0"
            style={{ background: `linear-gradient(to bottom, transparent ${fadeFrom}, ${parts.fadeTo})` }} />
        )}
        {badge && (
          <span
            className="absolute left-3 top-3 -rotate-3 rounded-xl px-3 py-1.5 font-extrabold uppercase tracking-wide shadow-lg"
            style={{ ...parts.badge, fontSize: sizePx(look, "badge", device), fontFamily: bodyFamily }}
            data-testid="banner-badge"
          >
            {badge}
          </span>
        )}
      </div>

      <div className={`relative flex flex-1 flex-col gap-3 p-5 ${big ? "lg:w-1/2 lg:p-8" : ""} ${centre ? "items-center text-center" : ""}`} style={{ marginTop: overlap }}>
        <div className={`flex flex-wrap gap-1.5 ${centre ? "justify-center" : ""}`}>
          {c.kind && <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={parts.chip}>{c.kind}</span>}
          <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={parts.chip}>{SIZE_LABEL[c.size] ?? c.size}</span>
        </div>
        <Title ref={titleRef} className="w-full" style={headlineStyle} data-testid="banner-headline">
          {header || preview ? headline : <Link to={href} className="hover:underline focus-visible:underline">{headline}</Link>}
        </Title>
        {headline !== c.name && <p className="-mt-2 text-xs font-semibold uppercase tracking-[0.14em]" style={parts.sub}>{c.name}</p>}
        {c.tagline && <p className="leading-snug" style={{ ...parts.sub, fontSize: sizePx(look, "line", device, big) }}>{c.tagline}</p>}

        {c.price != null ? (
          <p className={`flex flex-wrap items-baseline gap-x-3 ${centre ? "justify-center" : ""}`}>
            <span style={priceStyle}>{fmtKes(c.price)}</span>
            {c.startingNormalTotal != null && c.startingNormalTotal > c.price && (
              <span className="text-base line-through" style={parts.strike}>
                <span className="sr-only">Normally </span>{fmtKes(c.startingNormalTotal)}
              </span>
            )}
          </p>
        ) : null}
        {unavailable && <p className="text-sm font-semibold" style={parts.sub} data-testid="card-unavailable">{unavailable}</p>}

        <div className={centre ? "w-full text-left" : "w-full"}>
          <ComboInsideList items={inside} parts={parts} defaultOpen={listOpen} />
        </div>

        {preview && (
          <span className="mt-auto inline-flex items-center justify-center rounded-full px-6 py-3 shadow-md" style={buttonStyle} data-testid="banner-button">
            {buttonWords} <span aria-hidden="true" className="ml-1">→</span>
          </span>
        )}
        {variant === "card" && (
          <Link
            to={href}
            className="mt-auto inline-flex items-center justify-center rounded-full px-6 py-3 shadow-md transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
            style={buttonStyle}
            data-testid="banner-button"
          >
            {buttonWords} <span aria-hidden="true" className="ml-1">→</span>
          </Link>
        )}
      </div>
    </article>
  );
}
