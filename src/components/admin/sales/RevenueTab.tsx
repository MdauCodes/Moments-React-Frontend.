import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "@/services/adminApi";
import { salesApi, type CostCategory, type SalesCost } from "@/services/salesAnalyticsApi";
import {
  costDraftBody, costDraftProblem, saveFailureText, formatKesWhole, missingCostSentence, monthLabel, monthRange, revenueChartData,
  revenueCsv, revenueRows, type CostDraft, type Period,
} from "@/lib/salesAnalytics";
import { nairobiDateStamp, nairobiParts } from "@/lib/serverTime";
import { RevenueChart } from "./SalesCharts";
import { downloadCsv, LoadState, Panel, Table, useSalesData } from "./SalesBits";


function thisMonth(): string {
  const p = nairobiParts();
  return `${p.year}-${String(p.month + 1).padStart(2, "0")}`;
}

export function RevenueTab({ period, reloadKey, onSwitchedOff, canManageCosts, isSuperAdmin }: {
  period: Period; reloadKey: number; onSwitchedOff: () => void; canManageCosts: boolean; isSuperAdmin: boolean;
}) {
  const range = monthRange(period);
  const [changeTick, setChangeTick] = useState(0);
  const revenue = useSalesData(() => salesApi.revenue(range.from, range.to), [range.from, range.to, reloadKey, changeTick], onSwitchedOff);
  const months = revenue.data?.months ?? [];
  const current = thisMonth();
  const missing = months.filter((m) => m.missingCostProducts.length > 0);

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <p style={{ margin: 0, fontSize: 13, color: "var(--admin-muted)" }}>
        What is left = money from paid orders, minus what the goods sold cost, minus the costs entered here. It is not profit after tax.
      </p>
      <LoadState state={revenue}>
        {revenue.data && (
          <>
            <Panel
              title="Month by month"
              actions={
                <button type="button" className="admin-btn admin-btn-ghost" onClick={() => downloadCsv(`sales-revenue-${nairobiDateStamp()}.csv`, revenueCsv(months))}>
                  Download CSV
                </button>
              }
            >
              {months.length === 0 ? (
                <p style={{ margin: 0, color: "var(--admin-muted)" }}>No months in this period.</p>
              ) : (
                <div style={{ display: "grid", gap: 14 }}>
                  <RevenueChart data={revenueChartData(months)} />
                  <Table
                    caption="All amounts in KES. A month without costs entered shows No costs entered yet, not zero."
                    headers={["Month", "Revenue", "Cost of goods", "Costs", "What is left", "Left so far this year"]}
                    rows={revenueRows(months).map((r) => [r.label, r.revenue, r.costOfGoods, r.costs, r.left, r.runningLeft])}
                  />
                </div>
              )}
            </Panel>

            {missing.length > 0 && (
              <Panel title="Products sold without a cost price">
                <div style={{ display: "grid", gap: 12 }}>
                  {missing.map((m) => (
                    <div key={m.month} data-testid="missing-cost">
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{missingCostSentence(m, current)}</div>
                      <ul style={{ margin: "6px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
                        {m.missingCostProducts.map((p, i) => (
                          <li key={`${p.name}-${i}`} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
                            <span>{p.name} ({p.units} {p.units === 1 ? "unit" : "units"} sold)</span>
                            {p.productId ? (
                              <Link to={`/admin/products/${encodeURIComponent(p.productId)}`} className="admin-btn admin-btn-ghost" aria-label={`Open product ${p.name}`}>Open product</Link>
                            ) : (
                              <span style={{ color: "var(--admin-muted)" }}>Product removed</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </Panel>
            )}
          </>
        )}
      </LoadState>

      <CostsPanel
        months={months.map((m) => m.month)}
        current={current}
        reloadKey={reloadKey}
        canManageCosts={canManageCosts}
        isSuperAdmin={isSuperAdmin}
        onSwitchedOff={onSwitchedOff}
        onChanged={() => setChangeTick((t) => t + 1)}
      />
    </div>
  );
}

function CostsPanel({ months, current, reloadKey, canManageCosts, isSuperAdmin, onSwitchedOff, onChanged }: {
  months: string[]; current: string; reloadKey: number; canManageCosts: boolean; isSuperAdmin: boolean;
  onSwitchedOff: () => void; onChanged: () => void;
}) {
  const options = months.length ? [...months].reverse() : [current];
  const [month, setMonth] = useState<string>(options.includes(current) ? current : options[0]);
  useEffect(() => { if (!options.includes(month)) setMonth(options.includes(current) ? current : options[0]); }, [months.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const [listTick, setListTick] = useState(0);
  const costs = useSalesData(() => salesApi.costs(month), [month, reloadKey, listTick], onSwitchedOff);
  const cats = useSalesData(() => salesApi.categories(), [reloadKey, listTick], onSwitchedOff);
  const categories: CostCategory[] = (cats.data ?? []).filter((c) => c.active);

  const [form, setForm] = useState<null | { editing: SalesCost | null }>(null);
  const [removing, setRemoving] = useState<SalesCost | null>(null);
  const done = () => { setForm(null); setRemoving(null); setListTick((t) => t + 1); onChanged(); };

  return (
    <Panel
      title="Costs entered by hand"
      actions={
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ fontSize: 13, display: "flex", gap: 6, alignItems: "center" }}>
            Month
            <select className="admin-input" aria-label="Month for costs" value={month} onChange={(e) => { setMonth(e.target.value); setForm(null); setRemoving(null); }}>
              {options.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
          </label>
          {canManageCosts && <button type="button" className="admin-btn admin-btn-primary" onClick={() => { setRemoving(null); setForm({ editing: null }); }}>Add a cost</button>}
        </div>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <LoadState state={costs}>
          {(costs.data ?? []).length === 0 ? (
            <p data-testid="no-costs" style={{ margin: 0, color: "var(--admin-muted)" }}>No costs entered yet for {monthLabel(month)}.</p>
          ) : (
            <Table
              caption={`Costs for ${monthLabel(month)}. Every change is recorded with who made it and when.`}
              headers={canManageCosts ? ["Category", "Amount", "Note", "Last changed by", ""] : ["Category", "Amount", "Note", "Last changed by"]}
              rows={(costs.data ?? []).map((c) => {
                const who = `${c.updatedBy || c.createdBy || "Unknown"}${(c.updatedAt || c.createdAt) ? `, ${new Date((c.updatedAt || c.createdAt)!).toLocaleDateString("en-KE", { timeZone: "Africa/Nairobi" })}` : ""}`;
                const base = [c.categoryName, formatKesWhole(c.amount), c.note || "", who];
                return canManageCosts
                  ? [...base,
                    <span key="a" style={{ display: "inline-flex", gap: 6 }}>
                      <button type="button" className="admin-btn admin-btn-ghost" aria-label={`Edit cost ${c.categoryName} ${formatKesWhole(c.amount)}`} onClick={() => { setRemoving(null); setForm({ editing: c }); }}>Edit cost</button>
                      <button type="button" className="admin-btn admin-btn-ghost" aria-label={`Remove cost ${c.categoryName} ${formatKesWhole(c.amount)}`} onClick={() => { setForm(null); setRemoving(c); }}>Remove cost</button>
                    </span>]
                  : base;
              })}
            />
          )}
        </LoadState>

        {removing && <RemoveCostBox cost={removing} onCancel={() => setRemoving(null)} onDone={done} />}
        {form && canManageCosts && (
          <CostForm key={form.editing?.id ?? "new"} editing={form.editing} defaultMonth={month} categories={categories} onCancel={() => setForm(null)} onDone={done} />
        )}
        {canManageCosts && isSuperAdmin && <AddCategory onAdded={() => setListTick((t) => t + 1)} />}
      </div>
    </Panel>
  );
}

function CostForm({ editing, defaultMonth, categories, onCancel, onDone }: {
  editing: SalesCost | null; defaultMonth: string; categories: CostCategory[]; onCancel: () => void; onDone: () => void;
}) {
  const [draft, setDraft] = useState<CostDraft>({
    month: editing?.month?.slice(0, 7) ?? defaultMonth,
    categoryId: editing?.categoryId ?? "",
    amount: editing ? String(editing.amount) : "",
    note: editing?.note ?? "",
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof CostDraft, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  const save = async () => {
    const p = costDraftProblem(draft);
    setProblem(p);
    if (p) return;
    setSaving(true);
    setFailed(null);
    try {
      const body = costDraftBody(draft);
      if (editing) await salesApi.updateCost(editing.id, body);
      else await salesApi.addCost(body);
      onDone();
    } catch (err) {
      // Keep everything typed; say what the store said when it refused, else suggest a retry.
      setFailed(err instanceof ApiError ? saveFailureText(err.status, err.message) : saveFailureText(undefined, undefined));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      aria-label={editing ? "Edit cost" : "Add a cost"}
      onSubmit={(e) => { e.preventDefault(); void save(); }}
      style={{ display: "grid", gap: 10, border: "1px solid var(--admin-border)", borderRadius: 8, padding: 12 }}
    >
      <h4 style={{ margin: 0, fontSize: 14 }}>{editing ? "Edit cost" : "Add a cost"}</h4>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <label className="admin-label">Month
          <input className="admin-input" type="month" value={draft.month} onChange={(e) => set("month", e.target.value)} />
        </label>
        <label className="admin-label">Category
          <select className="admin-input" value={draft.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
            <option value="">Pick a category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="admin-label">Amount in KES
          <input className="admin-input" inputMode="decimal" value={draft.amount} onChange={(e) => set("amount", e.target.value)} />
        </label>
      </div>
      <label className="admin-label">Note (optional)
        <input className="admin-input" value={draft.note} maxLength={500} onChange={(e) => set("note", e.target.value)} />
      </label>
      {problem && <div role="alert" style={{ color: "var(--admin-danger, #b42318)", fontSize: 13 }}>{problem}</div>}
      {failed && <div role="alert" style={{ color: "var(--admin-danger, #b42318)", fontSize: 13 }}>{failed}</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="submit" className="admin-btn admin-btn-primary" disabled={saving}>
          {saving ? "Saving…" : failed ? "Try saving again" : editing ? "Save changes to cost" : "Save cost"}
        </button>
        <button type="button" className="admin-btn admin-btn-ghost" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  );
}

function RemoveCostBox({ cost, onCancel, onDone }: { cost: SalesCost; onCancel: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const go = async () => {
    setBusy(true);
    setFailed(false);
    try { await salesApi.removeCost(cost.id); onDone(); } catch { setFailed(true); } finally { setBusy(false); }
  };
  return (
    <div role="alertdialog" aria-label="Remove cost" style={{ border: "1px solid var(--admin-border)", borderRadius: 8, padding: 12, display: "grid", gap: 8 }}>
      <div style={{ fontSize: 14 }}>
        Remove the {cost.categoryName} cost of {formatKesWhole(cost.amount)} for {monthLabel(cost.month.slice(0, 7))}? It will no longer count, and the removal is recorded.
      </div>
      {failed && <div role="alert" style={{ color: "var(--admin-danger, #b42318)", fontSize: 13 }}>Could not remove it. Check your connection and try again.</div>}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="admin-btn admin-btn-primary" disabled={busy} onClick={() => void go()}>{failed ? "Try removing again" : "Remove cost"}</button>
        <button type="button" className="admin-btn admin-btn-ghost" disabled={busy} onClick={onCancel}>Keep cost</button>
      </div>
    </div>
  );
}

function AddCategory({ onAdded }: { onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [failed, setFailed] = useState(false);
  if (!open) return <div><button type="button" className="admin-btn admin-btn-ghost" onClick={() => setOpen(true)}>Add a category</button></div>;
  const save = async () => {
    if (!name.trim()) return;
    setFailed(false);
    try { await salesApi.addCategory(name.trim()); setName(""); setOpen(false); onAdded(); } catch { setFailed(true); }
  };
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <input className="admin-input" aria-label="New category name" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="button" className="admin-btn admin-btn-primary" onClick={() => void save()}>{failed ? "Try saving the category again" : "Save category"}</button>
      <button type="button" className="admin-btn admin-btn-ghost" onClick={() => { setOpen(false); setFailed(false); }}>Cancel</button>
      {failed && <span role="alert" style={{ fontSize: 13 }}>Could not save the category. The name may already exist.</span>}
    </div>
  );
}
