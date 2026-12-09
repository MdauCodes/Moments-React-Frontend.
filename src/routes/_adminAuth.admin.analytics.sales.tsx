import { useEffect, useMemo, useState } from "react";
import { AdminLayout } from "@/layouts/AdminLayout";
import { ComingSoon } from "@/components/admin/ComingSoon";
import { useAuth } from "@/contexts/AdminAuthContext";
import { resolveStaffRole } from "@/lib/roles";
import { salesApi, type SalesStatus } from "@/services/salesAnalyticsApi";
import { ApiError } from "@/services/adminApi";
import { customPeriod, periodFor, PERIOD_PRESETS, type Period, type PeriodPreset } from "@/lib/salesAnalytics";
import { serverNow } from "@/lib/serverTime";
import { TrendsTab } from "@/components/admin/sales/TrendsTab";
import { ProductsTab } from "@/components/admin/sales/ProductsTab";
import { StockTab } from "@/components/admin/sales/StockTab";
import { DeliveryTab } from "@/components/admin/sales/DeliveryTab";
import { RevenueTab } from "@/components/admin/sales/RevenueTab";

type TabId = "trends" | "products" | "stock" | "delivery" | "revenue";
const TABS: { id: TabId; label: string }[] = [
  { id: "trends", label: "Trends" },
  { id: "products", label: "Products" },
  { id: "stock", label: "Stock" },
  { id: "delivery", label: "Delivery" },
  { id: "revenue", label: "Revenue" },
];

/** The page as it would look, with no figures, shown blurred under Coming soon. */
function BlurredPreview() {
  return (
    <div style={{ position: "relative" }}>
      <div aria-hidden style={{ filter: "blur(6px)", pointerEvents: "none", userSelect: "none", opacity: 0.7 }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          {TABS.map((t) => <span key={t.id} className="admin-btn admin-btn-ghost">{t.label}</span>)}
        </div>
        <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
          {[0, 1, 2].map((i) => <div key={i} className="admin-panel" style={{ flex: 1, height: 84 }} />)}
        </div>
        <div className="admin-panel" style={{ height: 320 }} />
      </div>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <ComingSoon label="Sales and revenue" />
      </div>
    </div>
  );
}

function AdminAnalyticsSalesPage() {
  const { user } = useAuth();
  const isSuperAdmin = resolveStaffRole(user) === "SUPER_ADMIN";
  const [reloadKey, setReloadKey] = useState(0);
  const [status, setStatus] = useState<SalesStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [off, setOff] = useState(false);
  const [tab, setTab] = useState<TabId>("trends");
  const [period, setPeriod] = useState<Period>(() => periodFor("last30", serverNow()));
  const [picked, setPicked] = useState(false);
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [customProblem, setCustomProblem] = useState<string | null>(null);

  useEffect(() => { document.title = "Sales and revenue · Moments admin"; }, []);

  useEffect(() => {
    let cancelled = false;
    setStatusError(null);
    salesApi.status()
      .then((s) => { if (!cancelled) { setStatus(s); setOff(false); } })
      .catch((err) => {
        if (cancelled) return;
        setStatusError(err instanceof ApiError && err.status === 403
          ? "You do not have permission to see this page."
          : "The page could not be loaded. Check your connection and press the reload button.");
      });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const choose = (preset: Exclude<PeriodPreset, "custom">) => { setPeriod(periodFor(preset, serverNow())); setPicked(true); setCustomProblem(null); };
  const applyCustom = () => {
    const p = customPeriod(customFrom, customTo);
    if (!p) { setCustomProblem("Pick two dates."); return; }
    setCustomProblem(null); setPeriod(p); setPicked(true);
  };
  // The Revenue tab shows the last 12 months until a period is picked.
  const revenuePeriod = useMemo(() => (picked ? period : periodFor("last12m", serverNow())), [picked, period]);

  const canView = !!status?.canView && !off;
  const showTab: TabId = tab === "revenue" && !status?.canSeeRevenue ? "trends" : tab;
  const tabs = TABS.filter((t) => t.id !== "revenue" || status?.canSeeRevenue);
  const onOff = () => setOff(true);

  let body;
  if (statusError) {
    body = <div className="admin-panel" role="alert" style={{ padding: 16 }}>{statusError}</div>;
  } else if (!status) {
    body = <div className="admin-panel" style={{ padding: 16, color: "var(--admin-muted)" }}>Loading…</div>;
  } else if (!canView) {
    body = <BlurredPreview />;
  } else {
    body = (
      <div style={{ display: "grid", gap: 14 }}>
        {!status.enabled && (
          <div className="admin-panel" style={{ padding: 10, fontSize: 13 }} data-testid="switched-off-note">
            Switched off: only Super Admins see this page
          </div>
        )}
        <div role="tablist" aria-label="Sales and revenue" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={showTab === t.id} className={showTab === t.id ? "admin-btn admin-btn-primary" : "admin-btn admin-btn-ghost"} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="admin-panel" style={{ padding: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }} aria-label="Period">
          {PERIOD_PRESETS.filter((p) => p.value !== "custom").map((p) => (
            <button key={p.value} type="button" aria-pressed={picked && period.preset === p.value || (!picked && p.value === "last30")} className={(picked ? period.preset === p.value : p.value === "last30") ? "admin-btn admin-btn-primary" : "admin-btn admin-btn-ghost"} onClick={() => choose(p.value as Exclude<PeriodPreset, "custom">)}>
              {p.label}
            </button>
          ))}
          <label style={{ fontSize: 13 }}>From <input className="admin-input" type="date" aria-label="From date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} /></label>
          <label style={{ fontSize: 13 }}>To <input className="admin-input" type="date" aria-label="To date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} /></label>
          <button type="button" className="admin-btn admin-btn-ghost" onClick={applyCustom}>Show these dates</button>
          {customProblem && <span role="alert" style={{ fontSize: 13 }}>{customProblem}</span>}
        </div>
        {showTab === "trends" && <TrendsTab period={period} reloadKey={reloadKey} onSwitchedOff={onOff} />}
        {showTab === "products" && <ProductsTab period={period} reloadKey={reloadKey} onSwitchedOff={onOff} />}
        {showTab === "stock" && <StockTab reloadKey={reloadKey} onSwitchedOff={onOff} />}
        {showTab === "delivery" && <DeliveryTab period={period} reloadKey={reloadKey} onSwitchedOff={onOff} />}
        {showTab === "revenue" && status.canSeeRevenue && (
          <RevenueTab period={revenuePeriod} reloadKey={reloadKey} onSwitchedOff={onOff} canManageCosts={status.canManageCosts} isSuperAdmin={isSuperAdmin} />
        )}
      </div>
    );
  }

  return (
    <AdminLayout title="Sales and revenue" onReload={() => setReloadKey((k) => k + 1)}>
      <div className="admin-page-stack">{body}</div>
    </AdminLayout>
  );
}

export default AdminAnalyticsSalesPage;
