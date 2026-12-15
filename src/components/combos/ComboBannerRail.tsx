import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ComboBanner } from "@/components/combos/ComboBanner";
import type { ComboCard } from "@/lib/combos";

/** One banner, or several side to side with back and next under them and "N combos" over them. */
export function ComboBannerRail({ cards, label }: { cards: ComboCard[]; label: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  if (cards.length === 1) return <ComboBanner card={cards[0]} />;
  const go = (i: number) => {
    const el = ref.current;
    if (!el) return;
    el.scrollTo?.({ left: i * el.clientWidth, behavior: "smooth" });
    setAt(i);
  };
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">{cards.length} combos</p>
      <ul
        ref={ref}
        aria-label={label}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientWidth > 0) setAt(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-3 [scrollbar-width:none]"
      >
        {cards.map((c) => (
          <li key={c.id} className="w-full shrink-0 snap-start">
            <ComboBanner card={c} className="h-full" />
          </li>
        ))}
      </ul>
      {/* Back, a count and next: one dot per combo no longer fits across a phone. */}
      {cards.length > 1 && (
        <div className="mt-1 flex items-center justify-center gap-4">
          <button type="button" aria-label="Show the combo before" disabled={at <= 0} onClick={() => go(at - 1)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#174d33]/30 text-[#174d33] disabled:opacity-30">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <p className="min-w-[4.5rem] text-center text-sm text-muted-foreground" aria-live="polite" data-testid="rail-count">{at + 1} of {cards.length}</p>
          <button type="button" aria-label="Show the next combo" disabled={at >= cards.length - 1} onClick={() => go(at + 1)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#174d33]/30 text-[#174d33] disabled:opacity-30">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
