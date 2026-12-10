// Helpers for the staff combos list: readiness, filtering, sorting. Rules come from stepProblems (src/lib/combos.ts).
import { COMBO_STEPS, stepProblems, type StepInput } from "@/lib/combos";
import type { AdminCombo } from "@/services/adminComboApi";

export const COMBOS_PER_PAGE = 20;

/** What still stops a combo being switched on, in words (empty = ready). The same step checks as the edit page; like the
 *  store, a picture is not required to switch on (see comboNotes). */
export function comboNeeds(c: AdminCombo): string[] {
  const input: StepInput = {
    name: c.name, headline: c.headline ?? "", tagline: c.tagline ?? "", badgeText: c.badgeText ?? "", buttonText: c.buttonText ?? "",
    itemCount: c.items.length, percentOff: c.percentOff, largestPercent: c.largestPercent,
    startsAt: c.startsAt ?? "", endsAt: c.endsAt ?? "", editable: c.mode === "FLEXIBLE", minValue: c.minValue ?? "",
  };
  return COMBO_STEPS.flatMap((s) => stepProblems(s.id, input));
}

/** Worth fixing but not blocking (the edit page shows the same in its check list): the picture and the starting value. */
export function comboNotes(c: AdminCombo): string[] {
  const out: string[] = [];
  if (!c.pictureId) out.push("No approved picture yet.");
  else if (!c.pictureCurrent) out.push("The picture waits for a yes (the products changed).");
  const start = c.stock?.startingValue;
  if (c.mode === "FLEXIBLE" && c.minValue != null && start != null && start < c.minValue) {
    out.push(`Starting products come to KES ${Math.round(start).toLocaleString("en-KE")}, below the lowest value KES ${Math.round(c.minValue).toLocaleString("en-KE")}.`);
  }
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
    // Name, link (slug), kind of business, or a product inside it.
    if (q && ![c.name, c.slug, c.businessKindName, ...c.items.map((i) => i.productName)].some((v) => (v ?? "").toLowerCase().includes(q))) return false;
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

const STATUS_KEYS: readonly StatusFilter[] = ["ALL", "ON", "DRAFT", "OFF"];
const SORT_KEYS: readonly SortKey[] = ["newest", "name", "status"];

export interface ListFilters { status: StatusFilter; q: string; kind: string; type: string; sort: SortKey; page: number }

/** The list's search and filters, read from the address so Back and a reload keep them. */
export function filtersFromParams(p: URLSearchParams): ListFilters {
  const status = (p.get("status") ?? "").toUpperCase() as StatusFilter;
  const sort = (p.get("sort") ?? "") as SortKey;
  const type = p.get("type") ?? "";
  const page = Math.max(0, (Number(p.get("page")) || 1) - 1);
  return {
    status: STATUS_KEYS.includes(status) ? status : "ALL",
    q: p.get("q") ?? "",
    kind: p.get("kind") ?? "",
    type: type === "FIXED" || type === "FLEXIBLE" ? type : "",
    sort: SORT_KEYS.includes(sort) ? sort : "newest",
    page,
  };
}

/** The address for these filters: defaults are left out so a plain list has a plain address. */
export function paramsFromFilters(f: ListFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.status !== "ALL") p.set("status", f.status);
  if (f.kind) p.set("kind", f.kind);
  if (f.type) p.set("type", f.type);
  if (f.sort !== "newest") p.set("sort", f.sort);
  if (f.page > 0) p.set("page", String(f.page + 1));
  return p;
}
