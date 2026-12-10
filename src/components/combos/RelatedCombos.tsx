import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ComboListCard } from "@/components/combos/ComboListCard";
import { CardRail, RAIL_ITEM } from "@/components/combos/CardRail";
import { comboApi } from "@/services/comboApi";
import { relatedCombos, type ComboCard } from "@/lib/combos";

/** Under a combo: one row of other combos, the same kind of business first, then the same size. */
export function RelatedCombos({ current }: { current: Pick<ComboCard, "slug" | "kind" | "size"> }) {
  const [cards, setCards] = useState<ComboCard[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => comboApi.list()).then((c) => { if (!cancelled) setCards(c); }).catch(() => { if (!cancelled) setCards([]); });
    return () => { cancelled = true; };
  }, []);
  const shown = useMemo(() => relatedCombos(cards ?? [], current), [cards, current]);
  if (shown.length === 0) return null;
  return (
    <section className="bg-[#f3efe4]" aria-labelledby="related-combos-title" data-testid="related-combos">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="related-combos-title" className="font-display text-xl font-semibold sm:text-2xl">Combos like this one</h2>
            <p className="mt-1 text-sm text-muted-foreground">{current.kind ? `More sets for ${current.kind.trim().toLowerCase()} first, then sets of the same size.` : "Other sets of the same size first."}</p>
          </div>
          <Link to="/combos" className="rounded-full border border-[#174d33] bg-white px-5 py-2 text-sm font-semibold text-[#174d33] hover:bg-[#e8f1ea]">See all combos</Link>
        </div>
        <CardRail label="combos like this one" testId="related-combos-row">
          {shown.map((c) => (
            <li key={c.id} className={RAIL_ITEM} data-testid="related-combo"><ComboListCard card={c} className="w-full" /></li>
          ))}
        </CardRail>
      </div>
    </section>
  );
}
