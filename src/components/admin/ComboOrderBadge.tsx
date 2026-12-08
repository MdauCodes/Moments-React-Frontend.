import { Gift } from "lucide-react";
import { orderCombos } from "@/lib/combos";

type Line = { orderComboId?: string | null; comboName?: string | null };

/** Tells staff an order holds a combo. Renders nothing for an order without one. */
export function ComboOrderBadge({ items, showNames }: { items: ReadonlyArray<Line> | null | undefined; showNames?: boolean }) {
  const combos = orderCombos(items);
  if (combos.length === 0) return null;
  const names = combos.map((c) => c.name).join(", ");
  const label = combos.length > 1 ? `${combos.length} COMBOS` : "COMBO";
  const text = `Combo order: ${names}`;
  return (
    <>
      <span
        data-testid="combo-order-badge"
        title={text}
        style={{
          display: "inline-flex", alignItems: "center", gap: 3, marginLeft: 6, padding: "1px 6px", borderRadius: 999,
          fontSize: 10, fontWeight: 700, letterSpacing: "0.04em", fontFamily: "system-ui, sans-serif",
          background: "#e6f4ea", color: "#14532d",
        }}
      >
        <Gift size={11} aria-hidden="true" />
        {label}
        <span className="sr-only">{`, ${text}`}</span>
      </span>
      {showNames && (
        <div data-testid="combo-order-names" style={{ fontSize: 11, color: "var(--admin-muted, #6b7280)", marginTop: 2, fontFamily: "system-ui, sans-serif", fontWeight: 400 }}>
          Combo: {names}
        </div>
      )}
    </>
  );
}
