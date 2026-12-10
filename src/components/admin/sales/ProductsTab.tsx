import { useState } from "react";
import { Link } from "react-router-dom";
import { salesApi, type SalesProductRow } from "@/services/salesAnalyticsApi";
import { formatCount, formatKesWhole, type Period } from "@/lib/salesAnalytics";
import { COLOR } from "./SalesCharts";
import { LoadState, Panel, Segmented, useSalesData } from "./SalesBits";

export function ProductsTab({ period, reloadKey, onSwitchedOff }: { period: Period; reloadKey: number; onSwitchedOff: () => void }) {
  const [by, setBy] = useState<"value" | "units">("value");
  const state = useSalesData(() => salesApi.products(period.from, period.to, by, 20), [period.from, period.to, by, reloadKey], onSwitchedOff);
  const items: SalesProductRow[] = state.data?.items ?? [];
  const measure = (r: SalesProductRow) => (by === "value" ? r.value : r.units);
  const max = Math.max(1, ...items.map(measure));
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <Segmented label="Rank products" value={by} onChange={setBy} options={[{ value: "value", label: "By value" }, { value: "units", label: "By units" }]} />
      <LoadState state={state}>
        <Panel title="Top 20 products and combos">
          {items.length === 0 ? (
            <p style={{ color: "var(--admin-muted)", margin: 0 }}>No paid orders in this period.</p>
          ) : (
            <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }} aria-label="Products, largest first">
              {items.map((r, i) => (
                <li
                  key={`${r.name}-${i}`}
                  data-testid="product-row"
                  title={`${r.name}: ${formatKesWhole(r.value)}, ${formatCount(r.units)} units, ${formatCount(r.orders)} orders`}
                  style={{ display: "grid", gridTemplateColumns: "28px minmax(120px, 220px) 1fr auto", gap: 10, alignItems: "center" }}
                >
                  <span style={{ color: "var(--admin-muted)", fontSize: 12 }}>{i + 1}</span>
                  <span style={{ fontSize: 13, color: "var(--admin-text)" }}>
                    {r.name}
                    {r.kind === "COMBO" && <span style={{ color: "var(--admin-muted)" }}> (combo)</span>}
                  </span>
                  <span aria-hidden style={{ background: "var(--admin-border)", borderRadius: 4, height: 18 }}>
                    <span style={{ display: "block", width: `${Math.max(2, (measure(r) / max) * 100)}%`, height: "100%", background: COLOR.blue, borderRadius: 4 }} />
                  </span>
                  <span style={{ fontSize: 12.5, color: "var(--admin-text)", textAlign: "right" }}>
                    <b>{by === "value" ? formatKesWhole(r.value) : `${formatCount(r.units)} units`}</b>
                    <span style={{ color: "var(--admin-muted)" }}>
                      {by === "value" ? ` · ${formatCount(r.units)} units` : ` · ${formatKesWhole(r.value)}`} · {formatCount(r.orders)} {r.orders === 1 ? "order" : "orders"}
                    </span>
                    {r.kind === "PRODUCT" && !r.id && <span style={{ marginLeft: 8, color: "var(--admin-muted)" }}>Product removed</span>}
                    {r.kind === "PRODUCT" && r.id && (
                      <Link to={`/admin/products/${encodeURIComponent(r.id)}`} className="admin-btn admin-btn-ghost" style={{ marginLeft: 8 }} aria-label={`Open product ${r.name}`}>Open product</Link>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p style={{ fontSize: 12.5, color: "var(--admin-muted)", margin: "12px 0 0" }}>
            A combo is one row, counted once for each combo sold. Its products are not counted again as single products.
          </p>
        </Panel>
      </LoadState>
    </div>
  );
}
