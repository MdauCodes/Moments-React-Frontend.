import { useEffect, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { useComboList } from "@/hooks/useComboList";
import { readSearchMode, subscribeSearchMode, type ComboHit } from "@/lib/comboSearch";
import { ksh } from "@/lib/comboSaving";
import type { ComboCard } from "@/lib/combos";

export const useSearchMode = () => useSyncExternalStore(subscribeSearchMode, readSearchMode, readSearchMode);

/** Loads the combo list only while it is mounted, so plain browsing asks for nothing extra. */
export function ComboFeed({ onCards }: { onCards: (cards: ComboCard[] | null) => void }) {
  const { cards } = useComboList();
  useEffect(() => { onCards(cards); }, [cards, onCards]);
  return null;
}

/** One combo in search results: the same small row as a product. */
export function ComboSearchRow({ hit, highlighted = false, onClick, onMouseMove }: { hit: ComboHit; highlighted?: boolean; onClick?: () => void; onMouseMove?: () => void }) {
  const { card } = hit;
  const percent = Math.round(Number(card.percent ?? 0) * 10) / 10;
  return (
    <Link
      to={`/combos/${card.slug}`}
      onClick={onClick}
      onMouseMove={onMouseMove}
      data-highlighted={highlighted || undefined}
      className={`flex min-h-11 items-center gap-4 px-4 py-3 transition-colors md:px-5 ${highlighted ? "bg-secondary" : "hover:bg-secondary/60"}`}
    >
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-secondary">
        <ComboPicture card={card} items={card.itemsPreview ?? []} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-[15px] text-foreground">{card.name}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{hit.reason}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold text-foreground">{ksh(card.price)}</p>
        {percent > 0 && <p className="text-xs font-semibold text-accent">{percent}% off</p>}
      </div>
    </Link>
  );
}
