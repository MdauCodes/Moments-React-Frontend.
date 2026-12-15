import { useRef, useState } from "react";
import { ComboBanner } from "@/components/combos/ComboBanner";
import type { ComboCard } from "@/lib/combos";

/** One banner, or several side to side with dots under them and "N combos" over them. */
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
      <div className="mt-1 flex justify-center gap-2">
        {cards.map((c, i) => (
          <button
            key={c.id}
            type="button"
            aria-label={`Show combo ${i + 1} of ${cards.length}: ${c.name}`}
            aria-current={at === i}
            onClick={() => go(i)}
            className="flex h-11 min-w-[44px] items-center justify-center"
          >
            <span className={`block h-2.5 rounded-full transition-all ${at === i ? "w-6 bg-[#174d33]" : "w-2.5 bg-[#174d33]/30"}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
