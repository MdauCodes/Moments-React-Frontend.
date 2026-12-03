import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { SiteLayout } from "@/components/SiteLayout";
import { comboApi } from "@/services/comboApi";
import {
  COMBO_SIZES, SIZE_LABEL, cardUnavailableText, filterBySize, fmtKes, fmtPercent, groupByKind,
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
            <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {g.cards.map((c) => (
                <li key={c.id} className="overflow-hidden rounded-2xl border border-border bg-card">
                  <Link to={`/combos/${c.slug}`} className="block">
                    {c.pictureUrl ? (
                      <img src={c.pictureUrl} alt={c.name} className="h-48 w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="h-48 w-full bg-secondary" aria-hidden="true" />
                    )}
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-lg">{c.name}</h3>
                        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium">{SIZE_LABEL[c.size]}</span>
                      </div>
                      {c.price != null ? (
                        <>
                          <p className="mt-2 text-sm text-muted-foreground line-through">{fmtKes(c.startingNormalTotal)}</p>
                          <p className="font-display text-xl">{fmtKes(c.price)}</p>
                          <p className="text-sm font-semibold text-accent">Save {fmtKes(c.saving)} ({fmtPercent(c.percent)} off)</p>
                        </>
                      ) : (
                        <p className="mt-2 text-sm font-semibold text-destructive" data-testid="card-unavailable">
                          {cardUnavailableText(c) ?? "Not available right now."}
                        </p>
                      )}
                      {c.price != null && (
                        <p className={`mt-2 text-xs font-semibold ${c.inStock ? "text-forest" : "text-destructive"}`}>
                          {c.inStock ? "In stock" : (cardUnavailableText(c) ?? "Out of stock")}
                        </p>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </SiteLayout>
  );
}

export default CombosIndexPage;
