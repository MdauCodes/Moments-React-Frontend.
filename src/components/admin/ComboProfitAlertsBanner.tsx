import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/contexts/AdminAuthContext";
import { resolveStaffRole } from "@/lib/roles";
import { PERM } from "@/lib/permissions";
import { adminProfitApi, type ProfitAlert } from "@/services/adminProfitApi";

/** Shows open combo profit alerts on the staff dashboard. Renders nothing on any error or 403. */
export function ComboProfitAlertsBanner() {
  const { user, hasPermission } = useAuth();
  const allowed = resolveStaffRole(user) === "SUPER_ADMIN" || !!hasPermission?.(PERM.PRODUCT_MANAGE);
  const [alerts, setAlerts] = useState<ProfitAlert[]>([]);

  useEffect(() => {
    if (!allowed) return;
    let live = true;
    adminProfitApi.alerts().then((a) => { if (live && Array.isArray(a)) setAlerts(a); }).catch(() => { if (live) setAlerts([]); });
    return () => { live = false; };
  }, [allowed]);

  if (!allowed || alerts.length === 0) return null;
  const names = Array.from(new Set(alerts.map((a) => a.comboName))).slice(0, 3).join(", ");
  return (
    <div role="status" className="admin-panel" style={{ padding: 12, borderColor: "#f59e0b", display: "flex", gap: 8, justifyContent: "space-between", flexWrap: "wrap" }}>
      <span style={{ fontSize: 13 }}>
        {alerts.length === 1 ? "1 combo profit alert needs a look" : `${alerts.length} combo profit alerts need a look`}: {names}.
      </span>
      <Link to="/admin/combos/profit" style={{ fontSize: 13, fontWeight: 600 }}>Open combo profit</Link>
    </div>
  );
}
