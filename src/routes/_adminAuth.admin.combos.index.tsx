import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AdminLayout } from "@/layouts/AdminLayout";
import { reportAdminError } from "@/lib/adminErrorToast";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";
import { SIZE_LABEL } from "@/lib/combos";
import { ComboHostTools } from "@/components/admin/combos/ComboHostTools";
import { VisibilityChip } from "@/components/admin/combos/VisibilityChip";
import { ComboThumb } from "@/components/admin/combos/ComboThumb";

function dateText(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "none";
}

function pictureState(c: AdminCombo): string {
  if (!c.pictureId) return "No picture";
  return c.pictureCurrent ? "Approved, live" : "Needs a new picture";
}

function AdminCombosIndexPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminCombo[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setRows(await adminComboApi.list());
    } catch (e) {
      reportAdminError(e, "Failed to load combos");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  return (
    <AdminLayout title="Combos" actionLabel="New combo" onAction={() => navigate("/admin/combos/new")} onReload={load}>
      <div className="admin-page-stack">
        <ComboHostTools onChanged={() => void load()} />
        <div className="admin-panel" data-admin-table-scroll>
          <table className="admin-table">
            <thead>
              <tr><th></th><th>Name</th><th>Status</th><th>Customers see</th><th>Kind of business</th><th>Size</th><th>Percent off</th><th>Starts</th><th>Ends</th><th>Picture</th></tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={10}>Loading…</td></tr>}
              {!loading && rows.length === 0 && <tr><td colSpan={10}>No combos yet. Use "New combo".</td></tr>}
              {rows.map((c) => (
                <tr key={c.id}>
                  <td><ComboThumb name={c.name} pictureUrl={c.pictureUrl} imageUrls={c.imageUrls} productNames={c.items.map((i) => i.productName ?? "")} /></td>
                  <td><Link to={`/admin/combos/${c.id}`} className="underline">{c.name}</Link></td>
                  <td><span className={`admin-badge ${c.status === "ON" ? "admin-badge-ok" : "admin-badge-muted"}`}>{c.status}</span></td>
                  <td style={{ minWidth: 220 }}><VisibilityChip combo={c} /></td>
                  <td>{c.businessKindName ?? "none"}</td>
                  <td>{SIZE_LABEL[c.size]}</td>
                  <td>{c.percentOff}%</td>
                  <td>{dateText(c.startsAt)}</td>
                  <td>{dateText(c.endsAt)}</td>
                  <td>{pictureState(c)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

export default AdminCombosIndexPage;
