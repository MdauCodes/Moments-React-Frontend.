import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { SiteLayout } from "@/components/SiteLayout";
import { ComboListCard } from "@/components/combos/ComboListCard";
import { useComboList } from "@/hooks/useComboList";
import { CombosPageSkeleton } from "@/components/combos/ComboSkeletons";
import { defaultMember, filterFamiliesBySize, groupFamilies, FAMILY_SIZE_LABEL } from "@/lib/comboFamilies";
import { COMBO_SIZES, filterByKind, kindCounts, kindFromKeywords, type ComboSize } from "@/lib/combos";

function CombosIndexPage() {
  const { cards, error, retry } = useComboList();
  const [kind, setKind] = useState<string | "ALL">("ALL");
  const [searchParams] = useSearchParams();
  const kindApplied = useRef(false);
  const [size, setSize] = useState<ComboSize | "ALL">("ALL");
  const goneCombo = (useLocation().state as { goneCombo?: "ENDED" | "MISSING" } | null)?.goneCombo;

  useEffect(() => { document.title = "Combos · Moments Packaging"; }, []);

  const kinds = useMemo(() => kindCounts(cards ?? []).map((k) => ({ kind: k.kind, count: groupFamilies(filterByKind(cards ?? [], k.kind)).length })), [cards]);
  const familyTotal = useMemo(() => groupFamilies(cards ?? []).length, [cards]);
  useEffect(() => {
    if (kindApplied.current || !cards) return;
    kindApplied.current = true;
    setKind(kindFromKeywords(kinds.map((k) => k.kind), searchParams.get("kind")));
  }, [cards, kinds, searchParams]);
  const shown = useMemo(() => filterFamiliesBySize(groupFamilies(filterByKind(cards ?? [], kind)), size), [cards, kind, size]);
  const chip = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm font-medium ${on ? "border-[#174d33] bg-[#174d33] text-white" : "border-[#cfe0d5] bg-white hover:bg-[#e8f1ea]"}`;

  return (
    <SiteLayout>
      <section className="bg-[#e8f1ea]">
        <div className="mx-auto max-w-7xl px-5 py-10 sm:py-14 lg:px-8">
          <h1 className="font-display text-3xl font-semibold text-[#174d33] sm:text-4xl">Combos for your business</h1>
          <p className="mt-2 max-w-xl text-[#3b4a40]">Ready-made packaging sets for your kind of business, at a saving.</p>
          {goneCombo && (
            <p role="status" data-testid="gone-combo-note" className="mt-4 max-w-xl rounded-xl border border-[#cfe0d5] bg-white px-4 py-3 text-sm text-[#174d33]">
              {goneCombo === "ENDED" ? "The combo you opened has ended." : "The combo you opened is not available."} Here are the combos you can order today.
            </p>
          )}
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-5 py-8 lg:px-8">
        {cards && cards.length > 0 && (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by kind of business">
              <button type="button" aria-pressed={kind === "ALL"} onClick={() => setKind("ALL")} className={chip(kind === "ALL")}>All {familyTotal}</button>
              {kinds.map((k) => (
                <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)} className={chip(kind === k.kind)}>{k.kind} {k.count}</button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Filter by size">
              <span className="text-muted-foreground">Size</span>
              {(["ALL", ...COMBO_SIZES] as const).map((s) => (
                <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className={`rounded-full px-3 py-1 ${size === s ? "bg-[#e8f1ea] font-semibold text-[#1f6b45]" : "text-muted-foreground hover:bg-secondary"}`}>
                  {s === "ALL" ? "Any size" : FAMILY_SIZE_LABEL[s]}
                </button>
              ))}
            </div>
          </>
        )}
        {error && (
          <div className="mt-8">
            <p className="text-sm text-destructive">{error}</p>
            <button type="button" onClick={retry} className="mt-3 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90" data-testid="combos-try-again">Try again</button>
          </div>
        )}
        {!cards && !error && <CombosPageSkeleton />}
        {cards && shown.length === 0 && <p className="mt-8 text-sm text-muted-foreground">No combos here right now. Please check back soon.</p>}
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((f) => {
            const first = size === "ALL" ? defaultMember(f) : f.members.find((m) => m.size === size) ?? defaultMember(f);
            return <ComboListCard key={`${f.key}:${first.id}`} card={first} siblings={f.members} />;
          })}
        </div>
      </section>
    </SiteLayout>
  );
}

export default CombosIndexPage;
