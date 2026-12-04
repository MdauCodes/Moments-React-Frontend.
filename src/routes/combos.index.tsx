import { useEffect, useMemo, useState } from "react";
import { SiteLayout } from "@/components/SiteLayout";
import { ComboBannerRail } from "@/components/combos/ComboBannerRail";
import { comboApi } from "@/services/comboApi";
import {
  COMBO_SIZES, SIZE_LABEL, filterBySize, groupByKind,
  type ComboCard, type ComboSize,
} from "@/lib/combos";

function CombosIndexPage() {
  const [cards, setCards] = useState<ComboCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState<ComboSize | "ALL">("ALL");

  useEffect(() => {
    document.title = "Combos · Moments Packaging";
    comboApi.list().then(setCards).catch((e) => setError(e instanceof Error ? e.message : "Could not load combos."));
  }, []);

  const groups = useMemo(() => groupByKind(filterBySize(cards ?? [], size)), [cards, size]);

  return (
    <SiteLayout>
      <section className="mx-auto max-w-7xl px-5 py-10 sm:py-14 lg:px-8">
        <h1 className="font-display text-3xl sm:text-4xl">Combos</h1>
        <p className="mt-1 text-sm text-muted-foreground">Ready-made packaging sets for your kind of business, at a saving.</p>
        <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filter by size">
          {(["ALL", ...COMBO_SIZES] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={size === s}
              onClick={() => setSize(s)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium ${size === s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-secondary"}`}
            >
              {s === "ALL" ? "All sizes" : SIZE_LABEL[s]}
            </button>
          ))}
        </div>
        {error && <p className="mt-8 text-sm text-destructive">{error}</p>}
        {!cards && !error && <p className="mt-8 text-sm text-muted-foreground">Loading combos…</p>}
        {cards && groups.length === 0 && <p className="mt-8 text-sm text-muted-foreground">No combos here right now. Please check back soon.</p>}
        {groups.map((g) => (
          <div key={g.kind} className="mt-10">
            <h2 className="font-display text-2xl">{g.kind}</h2>
            <div className="mt-4"><ComboBannerRail cards={g.cards} label={`${g.kind} combos`} /></div>
          </div>
        ))}
      </section>
    </SiteLayout>
  );
}

export default CombosIndexPage;
