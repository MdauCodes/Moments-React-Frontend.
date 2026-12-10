import { Link } from "react-router-dom";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { NewPill } from "@/components/combos/NewPill";
import { ComboNamesLine } from "@/components/combos/ComboNamesLine";
import { SIZE_LABEL, fmtKes, forKindText, type ComboCard } from "@/lib/combos";

/** A combo in the Combos page: picture, tag, saving sticker, words, price, button. The price and button sit at the
 *  bottom, so cards side by side line up whatever their words; the picture never grows past its 4:3 box. */
export function ComboListCard({ card: c, className = "" }: { card: ComboCard; className?: string }) {
  const items = c.itemsPreview ?? [];
  const forKind = forKindText(c.kind);
  const pct = c.percent && c.percent > 0 ? Math.round(c.percent) : 0;
  return (
    <article aria-label={c.name} className={`flex flex-col overflow-hidden rounded-3xl border border-[#d8e4db] bg-white shadow-sm ${className}`}>
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#e8e4da]">
        <div className="absolute inset-0"><ComboPicture card={c} items={items} sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" /></div>
        <span className="absolute left-3 top-3 rounded-full bg-[#174d33] px-3 py-1 text-xs font-bold text-white">Combo</span>
        <NewPill since={c.newSince} className="absolute left-3 top-12" />
        {pct > 0 && (
          <span className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#9b3a22] text-sm font-bold text-white shadow-md" data-testid="combo-sticker">-{pct}%</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        {forKind && <p className="text-sm text-[#1f6b45]">{forKind}</p>}
        <h3 className="font-display text-xl font-semibold leading-tight"><Link to={`/combos/${c.slug}`} className="hover:underline">{c.name}</Link></h3>
        <p className="text-sm text-muted-foreground">{items.length > 0 ? `${items.length} products · ` : ""}{SIZE_LABEL[c.size] ?? c.size}</p>
        <ComboNamesLine items={items} />
        {c.price != null && (
          <p className="mt-auto flex items-baseline gap-2 pt-1" data-testid="combo-card-price">
            <span className="font-display text-xl font-bold text-[#9b3a22]">{fmtKes(c.price)}</span>
            {c.startingNormalTotal != null && c.startingNormalTotal > c.price && (
              <span className="text-sm text-muted-foreground line-through"><span className="sr-only">Normally </span>{fmtKes(c.startingNormalTotal)}</span>
            )}
          </p>
        )}
        <Link to={`/combos/${c.slug}`} className={`${c.price != null ? "mt-3" : "mt-auto"} inline-flex items-center justify-center rounded-full bg-[#1f6b45] px-5 py-2.5 text-sm font-bold text-white hover:brightness-110`} aria-label={`See this combo: ${c.name}`}>
          See this combo
        </Link>
      </div>
    </article>
  );
}
