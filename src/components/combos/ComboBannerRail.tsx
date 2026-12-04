import { ComboBanner } from "@/components/combos/ComboBanner";
import type { ComboCard } from "@/lib/combos";

/** Banners side by side: a swipe row on phones, a grid on wide screens. */
export function ComboBannerRail({ cards, label }: { cards: ComboCard[]; label: string }) {
  return (
    <ul
      aria-label={label}
      className="-mx-5 flex snap-x snap-mandatory items-start gap-4 overflow-x-auto px-5 pb-3 [scrollbar-width:thin] md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-3"
    >
      {cards.map((c) => (
        <li key={c.id} className="w-[85%] max-w-sm shrink-0 snap-start md:w-auto md:max-w-none">
          <ComboBanner card={c} className="h-full" />
        </li>
      ))}
    </ul>
  );
}
