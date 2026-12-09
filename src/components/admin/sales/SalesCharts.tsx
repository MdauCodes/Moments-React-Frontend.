// Charts for Sales and revenue. One y-scale per chart, hover tooltips, a legend for 2+ series, 2px lines,
// text in text colours. Colours come from the validated CATEGORICAL palette, in fixed order.
import {
  Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CATEGORICAL, CHART_AXIS, CHART_GRID, CHART_TEXT_MUTED, CHART_TEXT_SECONDARY } from "@/lib/analyticsPalette";
import { formatKesWhole } from "@/lib/salesAnalytics";

const AXIS = { fontSize: 11, fill: CHART_TEXT_MUTED };
const TIP = { background: "var(--admin-surface)", border: "1px solid var(--admin-border)", borderRadius: 8, fontSize: 12, color: CHART_TEXT_SECONDARY };
const LEGEND = { fontSize: 12, color: CHART_TEXT_SECONDARY };

export const COLOR = { blue: CATEGORICAL[0], orange: CATEGORICAL[1], aqua: CATEGORICAL[2], violet: CATEGORICAL[6] };

/** One line, one measure. */
export function MeasureLineChart({ data, dataKey, name, color, format }: {
  data: { label: string; [k: string]: string | number | null }[];
  dataKey: string; name: string; color: string; format: (v: number) => string;
}) {
  return (
    <div role="img" aria-label={`${name} over time. Use Show as table for the exact figures.`}>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART_GRID} vertical={false} />
          <XAxis dataKey="label" tick={AXIS} axisLine={{ stroke: CHART_AXIS }} tickLine={false} minTickGap={24} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={64} tickFormatter={(v: number) => format(v)} />
          <Tooltip contentStyle={TIP} formatter={(v: number) => format(v)} />
          <Line type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2} dot={data.length <= 31 ? { r: 3, fill: color } : false} activeDot={{ r: 5 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Stacked bars per month for the delivery mix. */
export function StackedMonthChart({ data, series }: {
  data: { label: string; [k: string]: string | number }[];
  series: { key: string; name: string; color: string }[];
}) {
  return (
    <div role="img" aria-label="Orders by how they were received, month by month. Use Show as table for the exact figures.">
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART_GRID} vertical={false} />
          <XAxis dataKey="label" tick={AXIS} axisLine={{ stroke: CHART_AXIS }} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={40} allowDecimals={false} />
          <Tooltip contentStyle={TIP} />
          <Legend wrapperStyle={LEGEND} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} stackId="mix" fill={s.color} stroke="var(--admin-surface)" strokeWidth={1} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface RevPoint {
  label: string; revenue: number; costOfGoods: number | null; costs: number | null; left: number | null;
  costOfGoodsText: string; costsText: string; leftText: string;
}

/** Revenue, cost of goods and costs as bars side by side, what is left as a line, all KES on one scale.
 *  Unknown figures are gaps, and the tooltip says why in words. */
export function RevenueChart({ data }: { data: RevPoint[] }) {
  return (
    <div role="img" aria-label="Revenue, cost of goods, costs and what is left, month by month. The table below has the exact figures.">
      <ResponsiveContainer width="100%" height={300}>
        <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART_GRID} vertical={false} />
          <XAxis dataKey="label" tick={AXIS} axisLine={{ stroke: CHART_AXIS }} tickLine={false} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} width={72} tickFormatter={(v: number) => formatKesWhole(v)} />
          <Tooltip
            contentStyle={TIP}
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as RevPoint;
              return (
                <div style={{ ...TIP, padding: 8 }}>
                  <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
                  <div>Revenue: {formatKesWhole(p.revenue)}</div>
                  <div>Cost of goods: {p.costOfGoodsText}</div>
                  <div>Costs: {p.costsText}</div>
                  <div>What is left: {p.leftText}</div>
                </div>
              );
            }}
          />
          <Legend wrapperStyle={LEGEND} />
          <Bar dataKey="revenue" name="Revenue" fill={COLOR.blue} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="costOfGoods" name="Cost of goods" fill={COLOR.orange} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="costs" name="Costs" fill={COLOR.aqua} radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          <Line type="monotone" dataKey="left" name="What is left" stroke={COLOR.violet} strokeWidth={2} dot={{ r: 3, fill: COLOR.violet }} connectNulls={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
