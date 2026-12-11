import { LIGHT_LABEL, type Light } from "@/lib/comboProfit";

const COLOUR: Record<Light, string> = { GREEN: "#16a34a", AMBER: "#f59e0b", RED: "#dc2626", NONE: "#9ca3af" };

/** A coloured dot with its words, so the light never depends on colour alone. */
export function LightDot({ light }: { light: Light }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }} data-light={light}>
      <span aria-hidden style={{ width: 10, height: 10, borderRadius: "50%", background: COLOUR[light], display: "inline-block" }} />
      <span style={{ fontSize: 12 }}>{LIGHT_LABEL[light]}</span>
    </span>
  );
}
