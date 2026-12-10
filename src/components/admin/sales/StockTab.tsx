import { useState } from "react";
import { Link } from "react-router-dom";
import { salesApi } from "@/services/salesAnalyticsApi";
import { filterStock, formatCount, perWeekText, weeksLeftText, type StockFilter } from "@/lib/salesAnalytics";
import { LoadState, Panel, Segmented, Table, Tile, useSalesData } from "./SalesBits";

export function StockTab({ reloadKey, onSwitchedOff }: { reloadKey: number; onSwitchedOff: () => void }) {
  const [filter, setFilter] = useState<StockFilter>("all");
  const state = useSalesData(() => salesApi.stock(), [reloadKey], onSwitchedOff);
  const s = state.data;
  const rows = s ? filterStock(s.items, filter) : [];
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <LoadState state={state}>
        {s && (
          <>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Tile testId="tile-instock" title="Products in stock" value={formatCount(s.inStock)} />
              <Tile testId="tile-low" title="Low on stock" value={formatCount(s.low)} />
              <Tile testId="tile-out" title="Out of stock" value={formatCount(s.out)} />
            </div>
            <Panel
              title="Every product, shortest stock first"
              actions={<Segmented label="Show products" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "low", label: "Low" }, { value: "out", label: "Out of stock" }]} />}
            >
              {rows.length === 0 ? (
                <p style={{ color: "var(--admin-muted)", margin: 0 }}>No products match.</p>
              ) : (
                <Table
                  caption="Weeks left is the stock now divided by how many sell each week"
                  headers={["Product", "Stock now", "Sold in the last 30 days", "Sells per week", "Weeks of stock left", ""]}
                  rows={rows.map((r) => [
                    r.name,
                    formatCount(r.stockCount),
                    formatCount(r.unitsSold30d),
                    perWeekText(r),
                    weeksLeftText(r),
                    r.productId ? (
                      <Link key="o" to={`/admin/products/${encodeURIComponent(r.productId)}`} className="admin-btn admin-btn-ghost" aria-label={`Open product ${r.name}`}>Open product</Link>
                    ) : "Product removed",
                  ])}
                />
              )}
            </Panel>
          </>
        )}
      </LoadState>
    </div>
  );
}
