import { Fragment, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { reportAdminError } from "@/lib/adminErrorToast";
import { KindExtrasEditor } from "@/components/admin/combos/KindExtrasEditor";
import { adminComboApi, type BusinessKind, type KindFaq } from "@/services/adminComboApi";

function AdminComboKindsPage() {
  const [rows, setRows] = useState<BusinessKind[]>([]);
  const [name, setName] = useState("");

  const load = async () => {
    try { setRows(await adminComboApi.kinds()); } catch (e) { reportAdminError(e, "Failed to load kinds of business"); }
  };
  useEffect(() => { void load(); }, []);

  async function add() {
    if (!name.trim()) return;
    try {
      await adminComboApi.createKind({ name: name.trim(), active: true });
      setName("");
      toast.success("Added.");
      await load();
    } catch (e) { reportAdminError(e, "Could not add it"); }
  }
  async function save(k: BusinessKind, patch: Partial<{ name: string; active: boolean; position: number | null; whoFor: string | null; faqs: KindFaq[] }>) {
    try {
      await adminComboApi.updateKind(k.id, {
        name: patch.name ?? k.name, industryId: k.industryId, position: patch.position === undefined ? k.position : patch.position,
        active: patch.active ?? k.active,
        whoFor: patch.whoFor === undefined ? k.whoFor : patch.whoFor,
        faqs: patch.faqs ?? k.faqs ?? undefined,
      });
      toast.success("Saved.");
      await load();
    } catch (e) { reportAdminError(e, "Could not save it"); }
  }

  return (
    <AdminLayout title="Kinds of business" onReload={load}>
      <div className="admin-page-stack">
        <div className="admin-panel" style={{ padding: 16, display: "flex", gap: 8 }}>
          <input className="admin-input" placeholder="New kind of business, for example Coffee shop" value={name}
            onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void add()} />
          <button type="button" className="admin-btn admin-btn-primary" onClick={() => void add()}>Add</button>
        </div>
        <div className="admin-panel" data-admin-table-scroll>
          <table className="admin-table">
            <thead><tr><th>Name</th><th>Industry</th><th>Order</th><th>Shown to customers</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={4}>None yet.</td></tr>}
              {rows.map((k) => (
                <Fragment key={k.id}>
                <tr>
                  <td>
                    <input className="admin-input" defaultValue={k.name}
                      onBlur={(e) => e.target.value.trim() && e.target.value !== k.name && void save(k, { name: e.target.value.trim() })} />
                  </td>
                  <td>{k.industryName ?? "none"}</td>
                  <td style={{ width: 110 }}>
                    <input className="admin-input" type="number" defaultValue={k.position ?? ""}
                      onBlur={(e) => void save(k, { position: e.target.value === "" ? null : Number(e.target.value) })} />
                  </td>
                  <td>
                    <label><input type="checkbox" checked={k.active} onChange={(e) => void save(k, { active: e.target.checked })} /> Active</label>
                  </td>
                </tr>
                <tr><td colSpan={4} style={{ paddingTop: 0 }}>
                  <KindExtrasEditor key={`${k.id}:${k.whoFor ?? ""}:${JSON.stringify(k.faqs ?? [])}`} whoFor={k.whoFor ?? ""} faqs={k.faqs ?? []}
                    onSave={(whoFor, faqs) => save(k, { whoFor: whoFor.trim() === "" ? null : whoFor.trim(), faqs })} />
                </td></tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

export default AdminComboKindsPage;
