import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SalesSwitchedOffError } from "@/services/salesAnalyticsApi";
import type { Change } from "@/lib/salesAnalytics";

export interface Loaded<T> { data: T | null; loading: boolean; error: string | null; retry: () => void }

/** Loads figures for a tab. Runs again when deps change or the page reload button is pressed (reloadKey). */
export function useSalesData<T>(load: () => Promise<T>, deps: unknown[], onSwitchedOff: () => void): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const offRef = useRef(onSwitchedOff);
  offRef.current = onSwitchedOff;
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadRef.current()
      .then((d) => { if (!cancelled) setData(d); })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof SalesSwitchedOffError) { offRef.current(); return; }
        setError("These figures could not be loaded. Check your connection and try again.");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const retry = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, retry };
}

export function LoadState({ state, children }: { state: Loaded<unknown>; children: ReactNode }) {
  if (state.error) {
    return (
      <div className="admin-panel" role="alert" style={{ padding: 16, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <span>{state.error}</span>
        <button type="button" className="admin-btn admin-btn-primary" onClick={state.retry}>Try again</button>
      </div>
    );
  }
  if (state.loading && !state.data) return <div className="admin-panel" style={{ padding: 16, color: "var(--admin-muted)" }}>Loading figures…</div>;
  return <>{children}</>;
}

export function Tile({ title, value, change, testId }: { title: string; value: string; change?: Change; testId?: string }) {
  return (
    <div className="admin-panel" style={{ padding: 14, flex: "1 1 200px" }} data-testid={testId}>
      <div style={{ fontSize: 13, color: "var(--admin-muted)" }}>{title}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: "var(--admin-text)", marginTop: 4 }}>{value}</div>
      {change && <div style={{ fontSize: 12, color: "var(--admin-muted)", marginTop: 4 }}>{change.text}</div>}
    </div>
  );
}

export function Panel({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="admin-panel" style={{ padding: 16 }}>
      {(title || actions) && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
          {title ? <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--admin-text)" }}>{title}</h3> : <span />}
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          className={value === o.value ? "admin-btn admin-btn-primary" : "admin-btn admin-btn-ghost"}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Table({ headers, rows, caption }: { headers: string[]; rows: ReactNode[][]; caption: string }) {
  return (
    <div data-admin-table-scroll style={{ overflowX: "auto" }}>
      <table className="admin-table">
        <caption style={{ textAlign: "left", fontSize: 12, color: "var(--admin-muted)", padding: "0 0 6px" }}>{caption}</caption>
        <thead><tr>{headers.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
