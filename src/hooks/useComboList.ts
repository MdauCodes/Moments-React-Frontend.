import { useCallback, useEffect, useState } from "react";
import { comboApi } from "@/services/comboApi";
import { COMBO_LIST_FRESH_MS, COMBO_LIST_WAIT_MS, comboListFlight, keepComboList, keptComboList } from "@/lib/comboListMemory";
import type { ComboCard } from "@/lib/combos";

const LOAD_FAILED = "Could not load combos. Please try again.";

function fetchShared(): Promise<ComboCard[]> {
  if (comboListFlight.current) return comboListFlight.current;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // a call that never answers must not hold back every page: give up, so "Try again" or the next page makes a new one
  const tooLong = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(LOAD_FAILED)), COMBO_LIST_WAIT_MS); });
  const call = Promise.resolve().then(() => comboApi.list()).then((cards) => {
    if (!Array.isArray(cards)) throw new Error(LOAD_FAILED); // the answer was cut off on the way
    if (comboListFlight.current === flight) keepComboList(cards); // not when staff changed a combo meanwhile
    return cards;
  });
  const flight: Promise<ComboCard[]> = Promise.race([call, tooLong])
    .finally(() => { clearTimeout(timer); if (comboListFlight.current === flight) comboListFlight.current = null; });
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
      (e) => { if (!cancelled && !kept) setError(e instanceof Error ? e.message : LOAD_FAILED); },
    );
    return () => { cancelled = true; };
  }, [tries]);

  const retry = useCallback(() => { setError(null); setTries((n) => n + 1); }, []);
  return { cards, error, retry };
}
