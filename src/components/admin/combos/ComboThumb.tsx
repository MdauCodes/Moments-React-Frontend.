import { useEffect, useState } from "react";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";

/** Small combo thumbnail for staff lists: the combo's live picture, else a collage (letter tiles) of its products. */
export function ComboThumb({ combo, size = 48 }: { combo: Pick<AdminCombo, "id" | "name" | "pictureId" | "items">; size?: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!combo.pictureId) { setUrl(null); return; }
    adminComboApi.pictures(combo.id)
      .then((list) => { if (!cancelled) setUrl(list.find((p) => p.id === combo.pictureId && p.status === "APPROVED")?.url ?? null); })
      .catch(() => { if (!cancelled) setUrl(null); });
    return () => { cancelled = true; };
  }, [combo.id, combo.pictureId]);
  return (
    <div data-testid="combo-thumb" style={{ width: size, height: size, borderRadius: 8, overflow: "hidden", flexShrink: 0 }}>
      <ComboPicture card={{ pictureUrl: url, name: combo.name }} items={combo.items.map((i) => ({ name: i.productName ?? "", imageUrl: null }))} />
    </div>
  );
}
