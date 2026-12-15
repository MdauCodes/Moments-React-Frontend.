import { useCallback, useEffect, useState } from "react";
import { comboApi } from "@/services/comboApi";
import { COMBO_LIST_FRESH_MS, comboListFlight, keepComboList, keptComboList } from "@/lib/comboListMemory";
import type { ComboCard } from "@/lib/combos";

function fetchShared(): Promise<ComboCard[]> {
  if (comboListFlight.current) return comboListFlight.current;
  const flight: Promise<ComboCard[]> = Promise.resolve()
    .then(() => comboApi.list())
    .then((cards) => { keepComboList(cards); return cards; })
    .finally(() => { if (comboListFlight.current === flight) comboListFlight.current = null; });
  comboListFlight.current = flight;
  return flight;
}

/** The live combos, shared by every section that shows them. `cards` is null only while there is nothing to show yet;
 *  `error` is set only when nothing could be loaded at all. */
export function useComboList(): { cards: ComboCard[] | null; error: string | null; retry: () => void } {
  const [cards, setCards] = useState<ComboCard[] | null>(() => keptComboList()?.cards ?? null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const kept = keptComboList();
    if (kept && kept.age < COMBO_LIST_FRESH_MS) { setCards(kept.cards); return; }
    fetchShared().then(
      (c) => { if (!cancelled) setCards(c); },
      (e) => { if (!cancelled && !kept) setError(e instanceof Error ? e.message : "Could not load combos."); },
    );
    return () => { cancelled = true; };
  }, [tries]);

  const retry = useCallback(() => { setError(null); setTries((n) => n + 1); }, []);
  return { cards, error, retry };
}
