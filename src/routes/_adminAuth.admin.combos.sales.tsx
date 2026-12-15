import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminLayout } from "@/layouts/AdminLayout";
import { reportAdminError } from "@/lib/adminErrorToast";
import { fmtKes } from "@/lib/combos";
import { christmasFirst, isChristmasCombo } from "@/lib/comboFamilies";
import {
  adminComboAnalyticsApi,
  type ComboAnalytics,
  type ComboSalesRow,
  type ComboStats,
} from "@/services/adminComboAnalyticsApi";

type Choice = "today" | "7" | "30" | "season" | "custom";
type Tab = "overview" | "each" | "trends";

const CHOICES: { id: Choice; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "season", label: "This season" },
  { id: "custom", label: "Custom" },
];
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "each", label: "Each combo" },
  { id: "trends", label: "Trends" },
];
const LINE_COLORS = ["#2563eb", "#16a34a", "#d97706", "#9333ea", "#0891b2", "#64748b"];
const XMAS_COLOR = "#dc2626";
const NORMAL_COLOR = "#2563eb";

// Dates are Nairobi days, whatever the browser's own time zone (the store counts Nairobi days).
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
function nairobiToday(now: Date): Date {
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(now); // YYYY-MM-DD
  return new Date(`${s}T00:00:00Z`);
}

function rangeFor(
  choice: Exclude<Choice, "custom">,
  now: Date = new Date(),
): { from: string; to: string } {
  const today = nairobiToday(now);
  if (choice === "today") return { from: ymd(today), to: ymd(today) };
  if (choice === "7") return { from: ymd(addDays(today, -6)), to: ymd(today) };
  if (choice === "30") return { from: ymd(addDays(today, -29)), to: ymd(today) };
  // The season runs 1 Dec to 6 Jan: in December it is this one, otherwise the last one (never an empty future season).
  const startYear =
    today.getUTCMonth() === 11 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  return { from: `${startYear}-12-01`, to: `${startYear + 1}-01-06` };
}

const money = (n: number | null | undefined) => (n == null ? "not known" : fmtKes(n));
const pct = (n: number | null | undefined) =>
  n == null
    ? "not known"
    : `${new Intl.NumberFormat("en-KE", { maximumFractionDigits: 1 }).format(n)}%`;
const num = (n: number | null | undefined) =>
  n == null ? "not known" : new Intl.NumberFormat("en-KE").format(n);

function csvCell(v: string | number | null): string {
  const s = v == null ? "" : String(v);
  // a value a spreadsheet would read as a formula is kept as text
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function comboCsv(rows: ComboSalesRow[]): string {
  const head = [
    "Combo",
    "Kind",
    "Times bought",
    "Combos sold",
    "Sales",
    "Customers saved",
    "Moments got",
    "Moments got %",
    "Viewed",
    "Put in a cart",
    "Checkout rate %",
    "Average order",
    "Swaps used",
    "Top swaps",
  ];
  const lines = rows.map((r) =>
    [
      r.name,
      r.kind,
      r.timesBought,
      r.combosSold,
      r.sales,
      r.customerSaved,
      r.momentsGot,
      r.momentsGotPercent,
      r.views,
      r.addedToCart,
      r.checkoutRate,
      r.averageOrder,
      r.swapsUsed,
      r.topSwaps.map((s) => `${s.productName} x${s.times}`).join("; "),
    ]
      .map(csvCell)
      .join(","),
  );
  return [head.map(csvCell).join(","), ...lines].join("\n");
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="admin-panel" style={{ padding: 12 }} data-testid={`tile-${label}`}>
      <div style={{ fontSize: 12 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 600 }}>{value}</div>
      {note ? <div style={{ fontSize: 11 }}>{note}</div> : null}
    </div>
  );
}

function SmallTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div style={{ overflowX: "auto", marginTop: 8 }}>
      <table style={{ width: "100%", fontSize: 12 }}>
        <thead>
          <tr style={{ textAlign: "left" }}>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Overview({ t }: { t: ComboStats }) {
  const funnel = [
    { step: "Viewed", value: t.views },
    { step: "Put in a cart", value: t.addedToCart },
    { step: "Bought", value: t.timesBought },
  ];
  const top = Math.max(1, ...funnel.map((f) => f.value));
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
          gap: 10,
        }}
      >
        <Tile label="Times bought" value={num(t.timesBought)} />
        <Tile label="Combos sold" value={num(t.combosSold)} />
        <Tile label="Sales" value={money(t.sales)} />
        <Tile label="Customers saved" value={money(t.customerSaved)} />
        <Tile
          label="Moments got"
          value={money(t.momentsGot)}
          note={`${pct(t.momentsGotPercent)}${t.costMissingLines > 0 ? `, ${t.costMissingLines} lines with no cost left out` : ""}`}
        />
        <Tile label="Put in a cart" value={num(t.addedToCart)} />
        <Tile label="Checkout rate" value={pct(t.checkoutRate)} />
        <Tile label="Average order" value={money(t.averageOrder)} />
      </div>
      <section className="admin-panel" style={{ padding: 16 }} aria-label="Funnel">
        <h3 style={{ fontWeight: 600 }}>From viewed to bought</h3>
        <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
          {funnel.map((f) => (
            <div
              key={f.step}
              style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}
            >
              <span style={{ width: 110 }}>{f.step}</span>
              <div style={{ flex: 1, background: "#f1f5f9", borderRadius: 4 }}>
                <div
                  style={{
                    width: `${(f.value / top) * 100}%`,
                    minWidth: 2,
                    height: 14,
                    background: NORMAL_COLOR,
                    borderRadius: 4,
                  }}
                />
              </div>
              <span style={{ width: 60, textAlign: "right" }}>{num(f.value)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

type SortKey =
  | "name"
  | "timesBought"
  | "combosSold"
  | "sales"
  | "customerSaved"
  | "momentsGot"
  | "momentsGotPercent"
  | "views"
  | "addedToCart"
  | "checkoutRate"
  | "averageOrder"
  | "swapsUsed";
const COLS: { key: SortKey; label: string; fmt: (r: ComboSalesRow) => string }[] = [
  { key: "timesBought", label: "Times bought", fmt: (r) => num(r.timesBought) },
  { key: "combosSold", label: "Combos sold", fmt: (r) => num(r.combosSold) },
  { key: "sales", label: "Sales", fmt: (r) => money(r.sales) },
  { key: "customerSaved", label: "Customers saved", fmt: (r) => money(r.customerSaved) },
  { key: "momentsGot", label: "Moments got", fmt: (r) => money(r.momentsGot) },
  { key: "momentsGotPercent", label: "Moments got %", fmt: (r) => pct(r.momentsGotPercent) },
  { key: "views", label: "Viewed", fmt: (r) => num(r.views) },
  { key: "addedToCart", label: "Put in a cart", fmt: (r) => num(r.addedToCart) },
  { key: "checkoutRate", label: "Checkout rate", fmt: (r) => pct(r.checkoutRate) },
  { key: "averageOrder", label: "Average order", fmt: (r) => money(r.averageOrder) },
  { key: "swapsUsed", label: "Swaps used", fmt: (r) => num(r.swapsUsed) },
];

const isXmasRow = (r: ComboSalesRow) => isChristmasCombo({ name: r.name, kind: r.kind } as never);

function EachCombo({ rows }: { rows: ComboSalesRow[] }) {
  const [sort, setSort] = useState<{ key: SortKey | null; dir: 1 | -1 }>({ key: null, dir: -1 });
  const sorted = useMemo(() => {
    let list = [...rows];
    if (sort.key) {
      const k = sort.key;
      list.sort((a, b) => {
        const x = a[k];
        const y = b[k];
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        const c = typeof x === "string" ? x.localeCompare(String(y)) : Number(x) - Number(y);
        return c * sort.dir;
      });
    }
    list = christmasFirst(list, isXmasRow);
    return list;
  }, [rows, sort]);

  const click = (key: SortKey) =>
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: key === "name" ? 1 : -1 },
    );

  function download() {
    const blob = new Blob([comboCsv(sorted)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "combo-sales.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="admin-panel" style={{ padding: 8 }}>
      <div style={{ padding: 8 }}>
        <button type="button" className="admin-btn admin-btn-ghost" onClick={download}>
          Download CSV
        </button>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th>
                <button type="button" onClick={() => click("name")}>
                  Combo
                </button>
              </th>
              {COLS.map((c) => (
                <th key={c.key}>
                  <button type="button" onClick={() => click(c.key)}>
                    {c.label}
                  </button>
                </th>
              ))}
              <th>Top swaps</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => {
              const x = isXmasRow(r);
              return (
                <tr
                  key={`${r.comboId ?? r.name}-${i}`}
                  data-testid="combo-sales-row"
                  data-christmas={x ? "yes" : "no"}
                  style={x ? { background: "#fef2f2" } : undefined}
                >
                  <td>
                    <b>{r.name}</b>
                    {x ? (
                      <span className="admin-badge" style={{ marginLeft: 6, fontSize: 11 }}>
                        Christmas
                      </span>
                    ) : null}
                    {r.kind ? <div style={{ fontSize: 11 }}>{r.kind}</div> : null}
                  </td>
                  {COLS.map((c) => (
                    <td key={c.key}>{c.fmt(r)}</td>
                  ))}
                  <td>
                    {r.topSwaps.length
                      ? r.topSwaps.map((s) => `${s.productName} (${s.times})`).join(", ")
                      : "none"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Trends({ data }: { data: ComboAnalytics }) {
  const tops = data.topComboDays;
  const lineData = useMemo(
    () =>
      data.days.map((d) => {
        const row: Record<string, string | number> = { date: d.date, total: d.sales };
        tops.forEach((c, i) => {
          row[`c${i}`] = c.points.find((p) => p.date === d.date)?.sales ?? 0;
        });
        return row;
      }),
    [data.days, tops],
  );
  const bars = useMemo(
    () =>
      christmasFirst(
        data.combos.map((c) => ({
          name: c.name,
          sales: c.sales,
          got: c.momentsGot ?? 0,
          gotKnown: c.momentsGot != null,
          saved: c.customerSaved,
          xmas: isXmasRow(c),
        })),
        (b) => b.xmas,
      ),
    [data.combos],
  );
  const axis = { fontSize: 11 };
  const fmt = (v: number) => fmtKes(v);
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <section className="admin-panel" style={{ padding: 16 }} aria-label="Sales by day">
        <h3 style={{ fontWeight: 600 }}>Sales each day</h3>
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={lineData}>
            <CartesianGrid stroke="#e5e7eb" vertical={false} />
            <XAxis dataKey="date" tick={axis} />
            <YAxis tick={axis} width={64} tickFormatter={fmt} />
            <Tooltip formatter={(v: number) => fmt(v)} />
            <Legend />
            <Line
              type="monotone"
              dataKey="total"
              name="All combos"
              stroke="#0f172a"
              strokeWidth={2}
              dot={false}
            />
            {tops.map((c, i) => (
              <Line
                key={c.comboId ?? c.name}
                type="monotone"
                dataKey={`c${i}`}
                name={c.name}
                stroke={LINE_COLORS[i % LINE_COLORS.length]}
                strokeWidth={2}
                dot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
        <SmallTable
          head={["Day", "Sales", "Orders", ...tops.map((c) => c.name)]}
          rows={data.days.map((d, i) => [
            d.date,
            money(d.sales),
            num(d.orders),
            ...tops.map((c) => money(Number(lineData[i][`c${tops.indexOf(c)}`]))),
          ])}
        />
      </section>

      <section className="admin-panel" style={{ padding: 16 }} aria-label="Sales by combo">
        <h3 style={{ fontWeight: 600 }}>Sales by combo</h3>
        <p style={{ fontSize: 12 }}>Christmas combos are red.</p>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={bars}>
            <CartesianGrid stroke="#e5e7eb" vertical={false} />
            <XAxis dataKey="name" tick={axis} />
            <YAxis tick={axis} width={64} tickFormatter={fmt} />
            <Tooltip formatter={(v: number) => fmt(v)} />
            <Bar dataKey="sales" name="Sales" radius={[4, 4, 0, 0]}>
              {bars.map((b, i) => (
                <Cell key={i} fill={b.xmas ? XMAS_COLOR : NORMAL_COLOR} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <SmallTable head={["Combo", "Sales"]} rows={bars.map((b) => [b.name, money(b.sales)])} />
      </section>

      <section
        className="admin-panel"
        style={{ padding: 16 }}
        aria-label="Moments got and customers saved"
      >
        <h3 style={{ fontWeight: 600 }}>Moments got and customers saved</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={bars}>
            <CartesianGrid stroke="#e5e7eb" vertical={false} />
            <XAxis dataKey="name" tick={axis} />
            <YAxis tick={axis} width={64} tickFormatter={fmt} />
            <Tooltip formatter={(v: number) => fmt(v)} />
            <Legend />
            <Bar dataKey="got" name="Moments got" fill="#16a34a" radius={[4, 4, 0, 0]} />
            <Bar dataKey="saved" name="Customers saved" fill="#d97706" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        <SmallTable
          head={["Combo", "Moments got", "Customers saved"]}
          rows={bars.map((b) => [b.name, b.gotKnown ? money(b.got) : "not known", money(b.saved)])}
        />
      </section>
    </div>
  );
}

function ComboSalesPage() {
  const [choice, setChoice] = useState<Choice>("30");
  const [custom, setCustom] = useState<{ from: string; to: string }>(() => rangeFor("30"));
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<ComboAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const range = useMemo(() => (choice === "custom" ? custom : rangeFor(choice)), [choice, custom]);
  const { from, to } = range;

  // Only the newest request may answer: an older, slower one for other dates is dropped.
  const latest = useRef(0);
  const load = useCallback(async () => {
    if (!from || !to) return;
    const mine = ++latest.current;
    setLoading(true);
    try {
      const d = await adminComboAnalyticsApi.get(from, to);
      if (mine !== latest.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (mine !== latest.current) return;
      setData(null);
      setError(e instanceof Error && e.message ? e.message : "Could not load combo sales");
      reportAdminError(e, "Failed to load combo sales");
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  }, [from, to]);
  useEffect(() => {
    void load();
  }, [load]);

  const empty = !!data && data.combos.length === 0 && data.totals.timesBought === 0;

  return (
    <AdminLayout title="Combo sales" onReload={load}>
      <div className="admin-page-stack">
        <section className="admin-panel" style={{ padding: 16 }} aria-label="Dates">
          <div
            role="group"
            aria-label="Date choices"
            style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
          >
            {CHOICES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={choice === c.id}
                className={`admin-btn ${choice === c.id ? "admin-btn-primary" : "admin-btn-ghost"}`}
                onClick={() => setChoice(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>
          {choice === "custom" && (
            <div style={{ display: "flex", gap: 12, marginTop: 10, flexWrap: "wrap" }}>
              <div>
                <label className="admin-label" htmlFor="sales-from">
                  From
                </label>
                <input
                  id="sales-from"
                  className="admin-input"
                  type="date"
                  value={custom.from}
                  onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
                />
              </div>
              <div>
                <label className="admin-label" htmlFor="sales-to">
                  To
                </label>
                <input
                  id="sales-to"
                  className="admin-input"
                  type="date"
                  value={custom.to}
                  onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
                />
              </div>
            </div>
          )}
          <p style={{ fontSize: 12, marginTop: 8 }}>
            Showing {from} to {to}.
          </p>
          {data?.costNote ? <p style={{ fontSize: 11 }}>{data.costNote}</p> : null}
          {data?.viewsNote ? <p style={{ fontSize: 11 }}>{data.viewsNote}</p> : null}
        </section>

        <div role="tablist" aria-label="Combo sales views" style={{ display: "flex", gap: 6 }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`admin-btn ${tab === t.id ? "admin-btn-primary" : "admin-btn-ghost"}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="admin-panel" role="alert" style={{ padding: 16 }}>
            <p>{error}</p>
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              style={{ marginTop: 8 }}
              onClick={() => void load()}
            >
              Try again
            </button>
          </div>
        )}
        {loading && !data && !error && <p style={{ fontSize: 13 }}>Loading.</p>}
        {empty && (
          <p className="admin-panel" style={{ padding: 16 }}>
            No combo sales in these dates.
          </p>
        )}
        {data && !empty && tab === "overview" && <Overview t={data.totals} />}
        {data && !empty && tab === "each" && <EachCombo rows={data.combos} />}
        {data && !empty && tab === "trends" && <Trends data={data} />}
      </div>
    </AdminLayout>
  );
}

export default ComboSalesPage;
