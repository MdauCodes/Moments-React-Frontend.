import { useEffect, useState } from "react";
import { toast } from "sonner";
import { reportAdminError } from "@/lib/adminErrorToast";
import { adminResources } from "@/services/adminResources";

export const SALES_SETTING_KEY = "analytics.sales.enabled";

/** Super Admin switch for the Sales and revenue page (setting analytics.sales.enabled). Off at first; only the
 *  owner says when it goes on. */
export function SalesSwitchCard() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setFailed(false);
    adminResources.settings.list()
      .then((rows) => setOn(rows.find((r) => r.key === SALES_SETTING_KEY)?.value === "true"))
      .catch(() => setFailed(true));
  };
  useEffect(load, []);

  const apply = async (next: boolean) => {
    setBusy(true);
    try {
      await adminResources.settings.upsert({
        key: SALES_SETTING_KEY,
        value: next ? "true" : "false",
        description: "Shows the Sales and revenue page to staff who can see analytics. Off: only Super Admins see it.",
      });
      setOn(next);
      toast.success(next ? "Sales and revenue is now on for staff" : "Sales and revenue is now off for staff");
    } catch (err) {
      reportAdminError(err, "Could not change the Sales and revenue switch");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-panel" style={{ padding: 20 }} data-testid="sales-switch-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>
            Sales and revenue page {on === null ? "" : on ? "is on" : "is off"}
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--admin-muted)" }}>
            When it is off, staff see this page as Coming soon, and only Super Admins can open it to check it. When it is on, everyone who can see Analytics can open it.
          </p>
          {failed && <p role="alert" style={{ margin: "6px 0 0", fontSize: 13 }}>The switch could not be read. <button type="button" className="admin-btn admin-btn-ghost" onClick={load}>Try again</button></p>}
        </div>
        <button type="button" className="admin-btn admin-btn-primary" disabled={busy || on === null} onClick={() => void apply(!on)}>
          {on ? "Switch off Sales and revenue" : "Switch on Sales and revenue"}
        </button>
      </div>
    </div>
  );
}
