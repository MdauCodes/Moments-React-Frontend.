import { useState } from "react";
import { salesApi } from "@/services/salesAnalyticsApi";
import {
  DELIVERY_MODE_LABEL, DELIVERY_MODES, formatCount, formatKesWhole, monthLabel, percentText, type DeliveryMode, type Period,
} from "@/lib/salesAnalytics";
import { COLOR, StackedMonthChart } from "./SalesCharts";
import { LoadState, Panel, Table, useSalesData } from "./SalesBits";

const SERIES: { key: DeliveryMode; name: string; color: string }[] = [
  { key: "PICKUP", name: DELIVERY_MODE_LABEL.PICKUP, color: COLOR.blue },
  { key: "MANUAL_DELIVERY", name: DELIVERY_MODE_LABEL.MANUAL_DELIVERY, color: COLOR.orange },
  { key: "TUMABODA_DELIVERY", name: DELIVERY_MODE_LABEL.TUMABODA_DELIVERY, color: COLOR.aqua },
];

export function DeliveryTab({ period, reloadKey, onSwitchedOff }: { period: Period; reloadKey: number; onSwitchedOff: () => void }) {
  const [asTable, setAsTable] = useState(false);
  const state = useSalesData(() => salesApi.delivery(period.from, period.to), [period.from, period.to, reloadKey], onSwitchedOff);
  const d = state.data;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <LoadState state={state}>
        {d && (() => {
          const modes = DELIVERY_MODES.map((m) => d.modes.find((x) => x.mode === m) ?? { mode: m, orders: 0, value: 0, sharePercent: 0 });
          const maxOrders = Math.max(1, ...modes.map((m) => m.orders));
          const monthData = d.months.map((m) => ({ label: monthLabel(m.month), ...Object.fromEntries(DELIVERY_MODES.map((k) => [k, m.counts?.[k] ?? 0])) }));
          return (
            <>
              <Panel title="How paid orders were received">
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
                  {modes.map((m, i) => (
                    <li key={m.mode} data-testid="mode-row" title={`${DELIVERY_MODE_LABEL[m.mode as DeliveryMode]}: ${m.orders} orders, ${formatKesWhole(m.value)}, ${percentText(m.sharePercent)}`}
                      style={{ display: "grid", gridTemplateColumns: "minmax(120px, 180px) 1fr auto", gap: 10, alignItems: "center" }}>
                      <span style={{ fontSize: 13 }}>{DELIVERY_MODE_LABEL[m.mode as DeliveryMode] ?? m.mode}</span>
                      <span aria-hidden style={{ background: "var(--admin-border)", borderRadius: 4, height: 18 }}>
                        <span style={{ display: "block", width: `${m.orders === 0 ? 0 : Math.max(2, (m.orders / maxOrders) * 100)}%`, height: "100%", background: SERIES[i].color, borderRadius: 4 }} />
                      </span>
                      <span style={{ fontSize: 12.5, textAlign: "right" }}>
                        <b>{formatCount(m.orders)} {m.orders === 1 ? "order" : "orders"}</b> · {formatKesWhole(m.value)} · {percentText(m.sharePercent)} of orders
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel
                title="How the mix changes month by month"
                actions={<button type="button" className="admin-btn admin-btn-ghost" onClick={() => setAsTable((v) => !v)}>{asTable ? "Show as chart" : "Show as table"}</button>}
              >
                {d.months.length === 0 ? (
                  <p style={{ color: "var(--admin-muted)", margin: 0 }}>No paid orders in this period.</p>
                ) : asTable ? (
                  <Table
                    caption="Number of paid orders by how they were received"
                    headers={["Month", ...SERIES.map((s) => s.name)]}
                    rows={d.months.map((m) => [monthLabel(m.month), ...DELIVERY_MODES.map((k) => formatCount(m.counts?.[k] ?? 0))])}
                  />
                ) : (
                  <StackedMonthChart data={monthData} series={SERIES} />
                )}
              </Panel>
            </>
          );
        })()}
      </LoadState>
    </div>
  );
}
