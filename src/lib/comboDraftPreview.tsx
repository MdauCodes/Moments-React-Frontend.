import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { ComboCard, ComboItemPreview } from "@/lib/combos";
import type { ComboLook } from "@/lib/comboLook";

/** One product slot of the combo being edited (unsaved form state). */
export interface DraftLine {
  comboItemId: string | null;
  productId: string;
  packQuantity: number;
  quantity: number;
  name: string;
  packName: string | null;
  unit?: string | null;
}

/** The combo as the editor has it now, saved or not. */
export interface ComboDraft {
  /** Null while the combo is not saved yet (the price check needs a saved combo). */
  comboId: string | null;
  card: ComboCard;
  items: ComboItemPreview[];
  look: ComboLook;
  description: string;
  lines: DraftLine[];
  percentOff: number;
  neverIds: string[];
}

export interface ComboDraftSink {
  publish: (d: ComboDraft | null) => void;
}

/** Provided by the combos test page; the editor publishes its draft to it. Not provided: nothing happens. */
export const ComboDraftPreviewContext = createContext<ComboDraftSink | null>(null);

export function ComboDraftPreviewProvider({ sink, children }: { sink: ComboDraftSink; children: ReactNode }) {
  return <ComboDraftPreviewContext.Provider value={sink}>{children}</ComboDraftPreviewContext.Provider>;
}

/** The editor calls this with its draft; it is cleared again when the editor goes away. */
export function usePublishComboDraft(draft: ComboDraft): void {
  const sink = useContext(ComboDraftPreviewContext);
  useEffect(() => {
    sink?.publish(draft);
  }, [sink, draft]);
  useEffect(() => () => sink?.publish(null), [sink]);
}
