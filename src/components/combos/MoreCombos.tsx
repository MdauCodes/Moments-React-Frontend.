import { ksh } from "@/lib/comboSaving";
import { NewPill } from "@/components/combos/NewPill";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { comboApi } from "@/services/comboApi";
import { filterByKind, fmtPercent, kindCounts, matchesSearch, type ComboCard } from "@/lib/combos";

/** "More combos for your shop": the other live combos, with a search box and business kind chips. */
export function MoreCombos({ currentSlug }: { currentSlug: string }) {
  const [cards, setCards] = useState<ComboCard[] | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<string | "ALL">("ALL");

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => comboApi.list()).then((c) => { if (!cancelled) setCards(c); }).catch(() => { if (!cancelled) setCards([]); });
    return () => { cancelled = true; };
  }, []);

  const others = useMemo(() => (cards ?? []).filter((c) => c.slug !== currentSlug), [cards, currentSlug]);
  const kinds = useMemo(() => kindCounts(others), [others]);
  const shown = useMemo(() => filterByKind(others, kind).filter((c) => matchesSearch(c, q)), [others, kind, q]);
  if (others.length === 0) return null;
  const chip = (on: boolean) => `rounded-full border px-3.5 py-1.5 text-sm font-medium ${on ? "border-[#174d33] bg-[#174d33] text-white" : "border-[#cfe0d5] bg-white hover:bg-[#e8f1ea]"}`;

  return (
    <section className="bg-[#f3efe4]" aria-labelledby="more-combos-title" data-testid="more-combos">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <h2 id="more-combos-title" className="font-display text-xl font-semibold">More combos for your shop</h2>
        <p className="mt-1 text-sm text-muted-foreground">Look at other sets from Moments, or search by the kind of shop you run.</p>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by shop type, e.g. bakery or cafe" aria-label="Search combos"
            className="w-full rounded-full border border-border bg-white py-2.5 pl-9 pr-4 text-sm" />
        </div>
        {kinds.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter by kind of business">
            <button type="button" aria-pressed={kind === "ALL"} onClick={() => setKind("ALL")} className={chip(kind === "ALL")}>All</button>
            {kinds.map((k) => (
              <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)} className={chip(kind === k.kind)}>{k.kind}</button>
            ))}
          </div>
        )}
        {shown.length === 0 ? (
          <p className="mt-6 text-sm text-muted-foreground" data-testid="more-empty">No combos match, <Link to="/combos" className="font-semibold text-accent underline">see all combos</Link></p>
        ) : (
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.slice(0, 6).map((c) => {
              const pct = c.percent && c.percent > 0 ? fmtPercent(c.percent) : null;
              const from = c.fromValue ?? c.startingNormalTotal ?? c.price ?? null;
              return (
                <li key={c.id} data-testid="more-combo-card">
                  <Link to={`/combos/${c.slug}`} className="flex gap-3 rounded-2xl border border-[#d8e4db] bg-white p-3 hover:shadow-md sm:flex-col sm:p-0 sm:overflow-hidden">
                    <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-[#e8e4da] sm:h-36 sm:w-full sm:rounded-none">
                      <ComboPicture card={c} items={c.itemsPreview ?? []} sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 96px" />
                      <NewPill since={c.newSince} className="absolute left-1.5 top-1.5 !px-2 !py-0.5 !text-[11px]" />
                      {pct && <span className="absolute right-1.5 top-1.5 rounded-full bg-[#9b3a22] px-2 py-0.5 text-[11px] font-bold text-white">{pct} off</span>}
                    </div>
                    <div className="min-w-0 flex-1 sm:p-3">
                      <p className="font-display font-semibold leading-tight">{c.name}</p>
                      {c.kind && <p className="text-xs text-muted-foreground">For {c.kind}</p>}
                      {from != null && <p className="mt-1 text-sm font-semibold">From {ksh(from)}</p>}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <Link to="/combos" className="mt-5 inline-flex w-full items-center justify-center rounded-full border border-[#174d33] bg-white px-5 py-2.5 text-sm font-semibold text-[#174d33] hover:bg-[#e8f1ea] sm:w-auto">See all combos</Link>
      </div>
    </section>
  );
}
