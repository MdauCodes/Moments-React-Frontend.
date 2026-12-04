import { Link } from "react-router-dom";
import { ComboInsideList } from "@/components/combos/ComboInsideList";
import {
  SIZE_LABEL, bannerBadge, bannerHeadline, bannerTheme, cardUnavailableText, fmtKes, type ComboCard, type ComboItemPreview,
} from "@/lib/combos";

interface Props {
  card: ComboCard;
  /** Overrides the card's own preview (the combo page builds it from its items when the store sent none). */
  items?: ComboItemPreview[];
  /** "card": in a list, with "Get this combo". "header": the top of the combo page, no link. "preview": the staff screen's look-alike. */
  variant?: "card" | "header" | "preview";
  /** The combo page opens the list straight away. */
  listOpen?: boolean;
  className?: string;
}

/** A combo as a shop banner: big picture, bold headline, saving badge, prices, chips, what is inside. */
export function ComboBanner({ card: c, items, variant = "card", listOpen, className = "" }: Props) {
  const theme = bannerTheme(c.bannerStyle);
  const headline = bannerHeadline(c);
  const badge = c.price != null || variant === "preview" ? bannerBadge(c) : null;
  const inside = items ?? c.itemsPreview ?? [];
  const href = `/combos/${c.slug}`;
  const header = variant === "header";
  const preview = variant === "preview";
  const unavailable = preview ? null : c.price == null ? cardUnavailableText(c) ?? "Not available right now." : !c.inStock ? cardUnavailableText(c) : null;
  const Title = header ? "h1" : "h3";

  return (
    <article
      className={`relative flex flex-col overflow-hidden rounded-3xl shadow-[0_18px_40px_-18px_oklch(0.2_0.03_60/0.55)] ${theme.root} ${header ? "lg:flex-row" : ""} ${className}`}
      aria-label={headline}
      data-banner-style={theme.style}
    >
      <div className={`relative ${header ? "lg:w-1/2" : ""}`}>
        {c.pictureUrl ? (
          <img src={c.pictureUrl} alt={c.name} loading={header ? "eager" : "lazy"} className={`w-full object-cover ${header ? "aspect-[4/3] lg:h-full lg:aspect-auto" : "aspect-[16/10]"}`} />
        ) : (
          <div className={`flex w-full items-center justify-center ${header ? "aspect-[4/3] lg:h-full lg:aspect-auto" : "aspect-[16/10]"} ${theme.panel}`} aria-hidden="true">
            <span className="font-display text-6xl font-bold opacity-40">{c.percent ? `-${Math.round(c.percent)}%` : "Combo"}</span>
          </div>
        )}
        {badge && (
          <span className={`absolute left-3 top-3 -rotate-3 rounded-xl px-3 py-1.5 text-sm font-extrabold uppercase tracking-wide shadow-lg sm:text-base ${theme.badge}`} data-testid="banner-badge">
            {badge}
          </span>
        )}
      </div>

      <div className={`flex flex-1 flex-col gap-3 p-5 ${header ? "lg:w-1/2 lg:p-8" : ""}`}>
        <div className="flex flex-wrap gap-1.5">
          {c.kind && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.chip}`}>{c.kind}</span>}
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${theme.chip}`}>{SIZE_LABEL[c.size] ?? c.size}</span>
        </div>
        <Title className={`font-display font-extrabold leading-tight tracking-tight ${header ? "text-3xl sm:text-4xl" : "text-2xl"}`}>
          {header || preview ? headline : <Link to={href} className="hover:underline focus-visible:underline">{headline}</Link>}
        </Title>
        {headline !== c.name && <p className={`-mt-2 text-xs font-semibold uppercase tracking-[0.14em] ${theme.sub}`}>{c.name}</p>}
        {c.tagline && <p className={`text-sm leading-snug ${theme.sub}`}>{c.tagline}</p>}

        {c.price != null ? (
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-display text-3xl font-extrabold">{fmtKes(c.price)}</span>
            {c.startingNormalTotal != null && c.startingNormalTotal > c.price && (
              <span className={`text-base line-through ${theme.strike}`}>
                <span className="sr-only">Normally </span>{fmtKes(c.startingNormalTotal)}
              </span>
            )}
          </p>
        ) : null}
        {unavailable && <p className="text-sm font-semibold" data-testid="card-unavailable">{unavailable}</p>}

        <ComboInsideList items={inside} theme={theme} defaultOpen={listOpen} />

        {preview && (
          <span className={`mt-auto inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-bold shadow-md ${theme.cta}`}>
            Get this combo <span aria-hidden="true" className="ml-1">→</span>
          </span>
        )}
        {variant === "card" && (
          <Link
            to={href}
            className={`mt-auto inline-flex items-center justify-center rounded-full px-6 py-3 text-sm font-bold shadow-md transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${theme.cta}`}
          >
            Get this combo <span aria-hidden="true" className="ml-1">→</span>
          </Link>
        )}
      </div>
    </article>
  );
}
