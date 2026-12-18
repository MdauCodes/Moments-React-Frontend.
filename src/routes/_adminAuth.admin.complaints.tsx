import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { reportAdminError } from "@/lib/adminErrorToast";
import { useAuth } from "@/contexts/AdminAuthContext";
import { PERM } from "@/lib/permissions";
import { resolveStaffRole } from "@/lib/roles";
import { adminResources, type ComplaintAdminDto, type ComplaintStatus } from "@/services/adminResources";
import { AdminIssueItemsSummary, AdminReceiptLine, IssueResolveDialog } from "@/components/admin/IssueResolveDialog";

const STATUS_FILTERS: { label: string; value: ComplaintStatus | "" }[] = [
  { label: "Open", value: "OPEN" },
  { label: "Being looked at", value: "IN_PROGRESS" },
  { label: "Resolved", value: "RESOLVED" },
  { label: "All", value: "" },
];

const STATUS_LABEL: Record<ComplaintStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "Being looked at",
  RESOLVED: "Resolved",
};

const STATUS_COLORS: Record<ComplaintStatus, { bg: string; fg: string }> = {
  OPEN: { bg: "rgba(234, 179, 8, 0.15)", fg: "#a16207" },
  IN_PROGRESS: { bg: "rgba(59, 130, 246, 0.15)", fg: "#1d4ed8" },
  RESOLVED: { bg: "rgba(34, 197, 94, 0.15)", fg: "#15803d" },
};

const REASON_LABEL: Record<string, string> = {
  NOT_RECEIVED: "Not received",
  LATE: "Late",
  DAMAGED: "Damaged",
  WRONG_ITEM: "Wrong item",
  MISSING_ITEM: "Missing item",
  QUALITY: "Quality",
  DELIVERY_RIDER: "Delivery rider",
  PAYMENT: "Payment",
  OTHER: "Something else",
};

/** Problems customers reported from the order emails, the track page or their account. */
function AdminComplaintsPage() {
  const { hasPermission, user } = useAuth();
  // The PATCH needs one of these; without them the page is read only.
  const canAct =
    resolveStaffRole(user) === "SUPER_ADMIN" ||
    [PERM.ORDER_PREPARE, PERM.ORDER_DISPATCH, PERM.ORDER_MANAGE_ALL].some((p) => hasPermission(p));
  const [rows, setRows] = useState<ComplaintAdminDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | "">("OPEN");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [itemResolveId, setItemResolveId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setRows((await adminResources.complaints.list(statusFilter || undefined)) ?? []);
    } catch (err) {
      reportAdminError(err, "Failed to load complaints");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function save(row: ComplaintAdminDto, status: ComplaintStatus, staffNote?: string) {
    setSavingId(row.id);
    try {
      const updated = await adminResources.complaints.update(row.id, { status, staffNote: staffNote?.trim() || undefined });
      setRows((prev) => prev.map((r) => (r.id === row.id ? updated : r)));
      setResolvingId(null);
      toast.success(status === "RESOLVED" ? "Marked resolved" : "Marked as being looked at");
    } catch (err) {
      reportAdminError(err, "Failed to update complaint");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <AdminLayout title="Complaints" onReload={load}>
      <div className="admin-page-stack">
        <div className="admin-panel" style={{ padding: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.label}
              className={`admin-btn ${statusFilter === f.value ? "admin-btn-primary" : "admin-btn-ghost"}`}
              onClick={() => setStatusFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="admin-panel" data-admin-table-scroll>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Problem</th>
                <th>Status</th>
                <th>Reported</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><div className="admin-empty">Loading complaints...</div></td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6}><div className="admin-empty">No complaints here.</div></td></tr>
              ) : (
                rows.map((r) => {
                  const colors = STATUS_COLORS[r.status];
                  return (
                    <tr key={r.id}>
                      <td><Link to="/admin/orders" className="underline"><b>{r.orderReference}</b></Link></td>
                      <td>
                        {r.customerName}
                        <div style={{ color: "var(--admin-muted)", fontSize: 11 }}>{r.customerEmail}</div>
                        {(r.contactPhone || r.customerPhone) && (
                          <div style={{ color: "var(--admin-muted)", fontSize: 11 }}>{r.contactPhone || r.customerPhone}</div>
                        )}
                      </td>
                      <td style={{ maxWidth: 280 }}>
                        <b style={{ fontSize: 12 }}>{REASON_LABEL[r.reason] ?? r.reason}</b>
                        <div style={{ fontSize: 12 }}>{r.details}</div>
                        <AdminIssueItemsSummary items={r.items} />
                        {r.staffNote && (
                          <div style={{ marginTop: 4, fontSize: 11, color: "var(--admin-muted)" }}>Note: {r.staffNote}</div>
                        )}
                        <AdminReceiptLine receipt={r.resolutionReceipt} />
                      </td>
                      <td>
                        <span style={{
                          display: "inline-flex", padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 600,
                          background: colors.bg, color: colors.fg,
                        }}>{STATUS_LABEL[r.status]}</span>
                      </td>
                      <td>{new Date(r.createdAt).toLocaleString("en-KE")}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {canAct && r.status === "OPEN" && (
                          <button
                            className="admin-btn admin-btn-ghost"
                            disabled={savingId === r.id}
                            onClick={() => void save(r, "IN_PROGRESS")}
                          >
                            Start looking at it
                          </button>
                        )}
                        {canAct && (r.items?.length ?? 0) > 0 && !r.resolutionReceipt && (
                          <button className="admin-btn admin-btn-primary" onClick={() => setItemResolveId(r.id)}>
                            Resolve
                          </button>
                        )}
                        {canAct && r.status !== "RESOLVED" && resolvingId !== r.id && !(r.items?.length) && (
                          <button
                            className="admin-btn admin-btn-ghost"
                            onClick={() => { setResolvingId(r.id); setDraftNote(r.staffNote ?? ""); }}
                          >
                            Mark resolved
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {canAct && itemResolveId && (() => {
          const row = rows.find((r) => r.id === itemResolveId);
          if (!row?.items?.length) return null;
          return (
            <IssueResolveDialog
              title={`Resolve complaint: ${row.orderReference}`}
              items={row.items}
              resolve={(body) => adminResources.complaints.resolve(row.id, body)}
              onResolved={(updated) => setRows((prev) => prev.map((x) => (x.id === row.id ? updated : x)))}
              onClose={() => setItemResolveId(null)}
            />
          );
        })()}

        {canAct && resolvingId && (() => {
          const row = rows.find((r) => r.id === resolvingId);
          if (!row) return null;
          return (
            <div className="admin-panel" style={{ padding: 16 }}>
              <div className="admin-label">Mark resolved: {row.orderReference}</div>
              <textarea
                rows={3}
                aria-label="Note (optional)"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="Note (optional): what was done"
                style={{ marginTop: 10, width: "100%", borderRadius: 8, border: "1px solid var(--admin-border)", padding: "8px 10px", fontSize: 13 }}
              />
              <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                <button className="admin-btn admin-btn-ghost" onClick={() => setResolvingId(null)}>Cancel</button>
                <button
                  className="admin-btn admin-btn-primary"
                  disabled={savingId === row.id}
                  onClick={() => void save(row, "RESOLVED", draftNote)}
                >
                  {savingId === row.id && <Loader2 size={14} className="mr-1 animate-spin inline" />}
                  Save
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </AdminLayout>
  );
}

export default AdminComplaintsPage;
