// The message the cart page puts into WhatsApp.
import type { CartItem, ComboGroup } from "@/contexts/CartContext";
import { cartPackName } from "@/lib/combos";
import { ksh } from "@/lib/comboSaving";

/** A line with no price must not read as free. */
const price = (n: number | null | undefined) => (Number(n) > 0 ? ksh(n) : "price to confirm");

export function cartWhatsAppMessage(items: CartItem[], combos: ComboGroup[], cartTotal: number): string {
  const lines = items.map((it, i) => {
    const packName = it.collectionName
      ? cartPackName(it.collectionName, it.collectionQuantity ?? it.packQuantity, it.unit)
      : "";
    const details = [
      `Qty ${it.quantity}`,
      it.size && `Size ${it.size}`,
      it.material && `Material ${it.material}`,
      it.finish && `Finish ${it.finish}`,
    ].filter(Boolean);
    return `${i + 1}. ${[it.productName, packName].filter(Boolean).join(", ")} — ${details.join(", ")}, ${price(it.lineTotal)}`;
  });
  const comboLines = combos.map((g, j) => {
    const total = g.result?.totalToPay ?? g.lines.reduce((s, l) => s + l.lineTotal, 0);
    const inside = g.lines
      .map((l) => `   ${l.productName}, ${(l.packQuantity ?? 1) > 1 ? `${l.quantity} x pack of ${l.packQuantity}` : `Qty ${l.quantity}`}`)
      .join("\n");
    return `${items.length + j + 1}. Combo ${g.name}, total to pay ${price(total)}\n${inside}`;
  });
  const all = [...lines, ...comboLines].join("\n");
  const unpriced = items.some((it) => !(Number(it.lineTotal) > 0));
  return `Hi Moments Packaging, I'd like to enquire about a custom quote:\n\n${all}\n\nSubtotal: ${price(cartTotal)} (shipping calculated at checkout${unpriced ? ", without the items to confirm" : ""})\n\nCould you confirm pricing and lead time?`;
}
