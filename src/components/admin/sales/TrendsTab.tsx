import { useEffect, useState } from "react";
import { salesApi } from "@/services/salesAnalyticsApi";
import {
  bucketLabel, changeVsPrevious, defaultBucket, formatCount, formatKesWhole, periodTooLong, trendCsv,
  valuePerOrderText, type Bucket, type Period,
} from "@/lib/salesAnalytics";
import { nairobiDateStamp } from "@/lib/serverTime";
import { COLOR, MeasureLineChart } from "./SalesCharts";
import { downloadCsv, LoadState, Panel, Segmented, Table, Tile, useSalesData } from "./SalesBits";

export function TrendsTab({ period, reloadKey, onSwitchedOff }: { period: Period; reloadKey: number; onSwitchedOff: () => void }) {
  const [by, setBy] = useState<Bucket>(() => defaultBucket(period));
  const [asTable, setAsTable] = useState(false);
  useEffect(() => { setBy(defaultBucket(period)); }, [period.from, period.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const tooLong = periodTooLong(period);
  const state = useSalesData(
    () => (tooLong ? Promise.resolve(null) : salesApi.trend(period.from, period.to, by)),
    [period.from, period.to, by, reloadKey],
    onSwitchedOff,
  );
  const t = state.data;
  if (tooLong) return <Panel>Pick a period of three years or less.</Panel>;
  return (
    <div className="admin-page-stack" style={{ display: "grid", gap: 14 }}>
      <Segmented
        label="Group figures"
        value={by}
        onChange={setBy}
        options={[{ value: "day", label: "By day" }, { value: "week", label: "By week" }, { value: "month", label: "By month" }]}
      />
      <LoadState state={state}>
        {t && (() => {
          const data = t.points.map((p) => ({
            label: bucketLabel(p.start, by),
            value: p.value,
            orders: p.orders,
            valuePerOrder: p.orders > 0 ? p.valuePerOrder : null,
          }));
          return (
            <>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <Tile testId="tile-value" title="Value" value={formatKesWhole(t.total.value)} change={changeVsPrevious(t.total.value, t.previous.value)} />
                <Tile testId="tile-orders" title="Number of orders" value={formatCount(t.total.orders)} change={changeVsPrevious(t.total.orders, t.previous.orders)} />
                <Tile
                  testId="tile-vpo"
                  title="Value per order"
                  value={valuePerOrderText(t.total.valuePerOrder, t.total.orders)}
                  change={t.total.orders > 0 ? changeVsPrevious(t.total.valuePerOrder, t.previous.valuePerOrder) : undefined}
                />
              </div>
              <Panel
                actions={
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" className="admin-btn admin-btn-ghost" onClick={() => setAsTable((v) => !v)}>
                      {asTable ? "Show as charts" : "Show as table"}
                    </button>
                    <button
                      type="button"
                      className="admin-btn admin-btn-ghost"
                      onClick={() => downloadCsv(`sales-trends-${nairobiDateStamp()}.csv`, trendCsv(t.points, by))}
                    >
                      Download CSV
                    </button>
                  </div>
                }
              >
                {asTable ? (
                  <Table
                    caption={`Paid orders, ${by === "day" ? "day by day" : by === "week" ? "week by week" : "month by month"}`}
                    headers={["Period", "Value", "Number of orders", "Value per order"]}
                    rows={t.points.map((p) => [bucketLabel(p.start, by), formatKesWhole(p.value), formatCount(p.orders), valuePerOrderText(p.valuePerOrder, p.orders)])}
                  />
                ) : (
                  <div style={{ display: "grid", gap: 18 }}>
                    <div><h4 style={{ margin: "0 0 4px", fontSize: 13 }}>Value</h4><MeasureLineChart data={data} dataKey="value" name="Value" color={COLOR.blue} format={formatKesWhole} /></div>
                    <div><h4 style={{ margin: "0 0 4px", fontSize: 13 }}>Number of orders</h4><MeasureLineChart data={data} dataKey="orders" name="Number of orders" color={COLOR.orange} format={formatCount} /></div>
                    <div><h4 style={{ margin: "0 0 4px", fontSize: 13 }}>Value per order</h4><MeasureLineChart data={data} dataKey="valuePerOrder" name="Value per order" color={COLOR.aqua} format={formatKesWhole} /></div>
                  </div>
                )}
              </Panel>
            </>
          );
        })()}
      </LoadState>
    </div>
  );
}
