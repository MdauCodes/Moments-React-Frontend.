import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { useAuth } from "@/contexts/AdminAuthContext";
import { resolveStaffRole } from "@/lib/roles";
import { reportAdminError } from "@/lib/adminErrorToast";
import { adminComboApi, type ComboLimits, type NeverDiscounted } from "@/services/adminComboApi";
import { ProductPicker } from "@/components/admin/combos/ProductPicker";

// Super Admin only. The menu hides it for everyone else and the server refuses anyway.
function AdminComboLimitsPage() {
  const { user } = useAuth();
  const isSuper = resolveStaffRole(user) === "SUPER_ADMIN";
  const [limits, setLimits] = useState<ComboLimits | null>(null);
  const [value, setValue] = useState("");
  const [never, setNever] = useState<NeverDiscounted[]>([]);

  const load = async () => {
    if (!isSuper) return;
    try {
      const [l, n] = await Promise.all([adminComboApi.limits(), adminComboApi.neverList()]);
      setLimits(l);
      setValue(String(l.largestPercent));
      setNever(n.filter((x) => x.comboId == null));
    } catch (e) { reportAdminError(e, "Failed to load the limits"); }
  };
  useEffect(() => { void load(); }, [isSuper]);

  if (!isSuper) {
    return <AdminLayout title="Combo limits"><div className="admin-panel" style={{ padding: 16 }}>Only the Super Admin can open this page.</div></AdminLayout>;
  }

  async function saveLimit() {
    try {
      setLimits(await adminComboApi.setLimits(Number(value)));
      toast.success("Saved.");
    } catch (e) { reportAdminError(e, "Could not save the limit"); }
  }

  return (
    <AdminLayout title="Combo limits" onReload={load}>
      <div className="admin-page-stack">
        <div className="admin-panel" style={{ padding: 16 }}>
          <label className="admin-label" htmlFor="largest">Largest percent off any combo</label>
          <div style={{ display: "flex", gap: 8, marginTop: 6, maxWidth: 320 }}>
            <input id="largest" className="admin-input" type="number" min={0} max={100} step="0.5" value={value} onChange={(e) => setValue(e.target.value)} />
            <button type="button" className="admin-btn admin-btn-primary" onClick={() => void saveLimit()}>Save</button>
          </div>
          {limits?.updatedAt && <p style={{ fontSize: 12, marginTop: 6 }}>Last changed {new Date(limits.updatedAt).toLocaleString()}</p>}
        </div>
        <div className="admin-panel" style={{ padding: 16 }}>
          <h3 style={{ fontWeight: 600 }}>Never discounted, for every combo</h3>
          <p style={{ fontSize: 12, margin: "4px 0 10px" }}>These products can be inside a combo but never get a discount.</p>
          <ProductPicker label="Add a product" onPick={async (p) => {
            try { await adminComboApi.neverAdd(p.productId, null); await load(); } catch (e) { reportAdminError(e, "Could not add it"); }
          }} />
          <ul style={{ marginTop: 10 }}>
            {never.length === 0 && <li style={{ fontSize: 13 }}>None.</li>}
            {never.map((n) => (
              <li key={n.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--admin-border)" }}>
                <span>{n.productName}</span>
                <button type="button" className="admin-btn admin-btn-ghost" onClick={async () => {
                  try { await adminComboApi.neverRemove(n.id); await load(); } catch (e) { reportAdminError(e, "Could not remove it"); }
                }}>Remove</button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </AdminLayout>
  );
}

export default AdminComboLimitsPage;
