import { CARD_PRODUCT_NAMES, previewNames, type ComboItemPreview } from "@/lib/combos";

/** The first few products in a combo, then "…" when there are more: the customer opens the combo to see them all. */
export function ComboNamesLine({ items, max = CARD_PRODUCT_NAMES, className = "" }: { items: ComboItemPreview[] | null | undefined; max?: number; className?: string }) {
  const { names, more } = previewNames(items, max);
  if (names.length === 0) return null;
  return (
    <p className={`text-sm text-[#3d3a30] ${className}`} data-testid="combo-names">
      {names.join(", ")}{more ? ", …" : ""}
    </p>
  );
}
