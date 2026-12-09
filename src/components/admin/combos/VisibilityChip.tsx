import type { CSSProperties } from "react";
import { VISIBILITY_CHIP, visibilityOf, type Badge, type Tone } from "@/lib/combos";
import type { AdminCombo } from "@/services/adminComboApi";

const TONE_STYLE: Record<Tone, CSSProperties> = {
  ok: { background: "#dcfce7", color: "#166534", borderColor: "#86efac" },
  warn: { background: "#fef3c7", color: "#92400e", borderColor: "#fcd34d" },
  bad: { background: "#fee2e2", color: "#991b1b", borderColor: "#fca5a5" },
  muted: { background: "#f1f5f9", color: "#475569", borderColor: "#cbd5e1" },
};

/** A small coloured pill. */
export function ToneChip({ badge, testId, small }: { badge: Badge; testId?: string; small?: boolean }) {
  return (
    <span data-testid={testId} data-tone={badge.tone} style={{
      ...TONE_STYLE[badge.tone], display: "inline-flex", alignItems: "center", whiteSpace: "nowrap", borderWidth: 1, borderStyle: "solid",
      borderRadius: 999, fontWeight: 700, fontSize: small ? 10.5 : 11.5, padding: small ? "1px 7px" : "2px 9px", lineHeight: 1.4,
    }}>{badge.label}</span>
  );
}

type Visible = Pick<AdminCombo, "status" | "startsAt" | "endsAt" | "visibility">;

/** What a customer gets from the combo now: a coloured chip and the store's sentence. */
export function VisibilityChip({ combo, withSentence = true, onDark }: { combo: Visible; withSentence?: boolean; onDark?: boolean }) {
  const v = visibilityOf(combo);
  return (
    <span data-testid="combo-visibility" style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap", minWidth: 0 }}>
      <ToneChip badge={VISIBILITY_CHIP[v.state]} testId="combo-visibility-chip" />
      {withSentence && <span data-testid="combo-visibility-sentence" style={{ fontSize: 12, color: onDark ? "inherit" : undefined }}>{v.sentence}</span>}
    </span>
  );
}
