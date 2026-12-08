// Helpers for the staff combos list: readiness, filtering, sorting. Rules come from stepProblems (src/lib/combos.ts).
import { COMBO_STEPS, stepProblems, type StepInput } from "@/lib/combos";
import type { AdminCombo } from "@/services/adminComboApi";

export const COMBOS_PER_PAGE = 20;

/** What still stops a combo being switched on, in words (empty = ready). Same step checks as the edit page, plus the picture. */
export function comboNeeds(c: AdminCombo): string[] {
  const input: StepInput = {
    name: c.name, headline: c.headline ?? "", tagline: c.tagline ?? "", badgeText: c.badgeText ?? "", buttonText: c.buttonText ?? "",
    itemCount: c.items.length, percentOff: c.percentOff, largestPercent: c.largestPercent,
    startsAt: c.startsAt ?? "", endsAt: c.endsAt ?? "", editable: c.mode === "FLEXIBLE", minValue: c.minValue ?? "",
  };
  const out = COMBO_STEPS.flatMap((s) => stepProblems(s.id, input));
  if (!c.pictureId) out.push("Add an approved picture.");
  else if (!c.pictureCurrent) out.push("The picture waits for a yes (the products changed).");
  return out;
}

export type StatusFilter = "ALL" | "ON" | "DRAFT" | "OFF";
export type SortKey = "newest" | "name" | "status";

export function filterCombos(rows: AdminCombo[], o: { status: StatusFilter; q: string; kind: string; type: string }): AdminCombo[] {
  const q = o.q.trim().toLowerCase();
  return rows.filter((c) => {
    if (o.status !== "ALL" && c.status !== o.status) return false;
    if (o.kind && (c.businessKindName ?? "") !== o.kind) return false;
    if (o.type === "FIXED" && c.mode === "FLEXIBLE") return false;
    if (o.type === "FLEXIBLE" && c.mode !== "FLEXIBLE") return false;
    if (q && ![c.name, c.slug, c.businessKindName].some((v) => (v ?? "").toLowerCase().includes(q))) return false;
    return true;
  });
}

const STATUS_ORDER: Record<string, number> = { ON: 0, DRAFT: 1, OFF: 2 };

export function sortCombos(rows: AdminCombo[], key: SortKey): AdminCombo[] {
  const out = [...rows];
  if (key === "name") out.sort((a, b) => a.name.localeCompare(b.name));
  else if (key === "status") out.sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || a.name.localeCompare(b.name));
  else out.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  return out;
}
