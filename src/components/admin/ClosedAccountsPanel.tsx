import { useEffect, useState } from "react";
import { toast } from "sonner";
import { reportAdminError } from "@/lib/adminErrorToast";
import { useAuth } from "@/contexts/AdminAuthContext";
import { adminResources, type ClosedCustomerDto } from "@/services/adminResources";

const PAGE_SIZE = 20;

function closedOn(iso?: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-KE", { dateStyle: "medium", timeZone: "Africa/Nairobi" }) : "—";
}

/** Closed customer accounts. Nothing was erased, so an Admin can open one again. */
export function ClosedAccountsPanel({ onRestored }: { onRestored: () => void }) {
  const { isAdmin } = useAuth();
  const [rows, setRows] = useState<ClosedCustomerDto[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(0);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let left = false;
    setLoading(true);
    setFailed(false);
    adminResources.closedCustomers.list({ q: q.trim() || undefined, page, size: PAGE_SIZE })
      .then((res) => { if (!left) { setRows(res.rows); setTotalPages(res.totalPages ?? 1); } })
      .catch((err) => {
        if (left) return;
        setRows([]);
        setFailed(true);
        reportAdminError(err, "Failed to load closed accounts");
      })
      .finally(() => { if (!left) setLoading(false); });
    return () => { left = true; };
  }, [q, page]);

  const restore = async (c: ClosedCustomerDto) => {
    if (!confirm(`Restore the account of ${c.name}? They can sign in again and it returns to the customer list.`)) return;
    setBusyId(c.id);
    try {
      await adminResources.closedCustomers.restore(c.id);
      toast.success("Account restored");
      onRestored();
    } catch (err) {
      reportAdminError(err, "Restore failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-panel">
      <div className="admin-toolbar" data-admin-toolbar>
        <input
          className="admin-input"
          placeholder="Search by name, email, phone…"
          value={q}
          onChange={(e) => { setPage(0); setQ(e.target.value); }}
          style={{ maxWidth: 320 }}
        />
      </div>
      <p style={{ padding: "0 14px 12px", fontSize: 13, color: "var(--admin-muted)" }}>
        These customers cannot sign in and get no marketing. Their details are kept.
        {!isAdmin && " Only an Admin can restore an account."}
      </p>
      <div data-admin-table-scroll>
        <table className="admin-table">
          <thead>
            <tr><th>Customer</th><th>Closed on</th><th>Customer asked</th><th /></tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4}><div className="admin-empty">Loading closed accounts…</div></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={4}><div className="admin-empty">{failed ? "Could not load closed accounts. Reload to try again." : "No closed accounts."}</div></td></tr>
            ) : rows.map((c) => (
              <tr key={c.id}>
                <td>
                  <b>{c.name}</b>
                  <div style={{ color: "var(--admin-muted)", fontSize: 11 }}>{c.email}{c.phone ? ` · ${c.phone}` : ""}</div>
                </td>
                <td>{closedOn(c.closedAt)}</td>
                <td>{c.askedByCustomer ? "Yes" : "No"}</td>
                <td>
                  {isAdmin && (
                    <button className="admin-btn admin-btn-ghost" disabled={busyId !== null} onClick={() => void restore(c)}>
                      {busyId === c.id ? "Restoring…" : "Restore account"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: 14 }} data-admin-pagination>
          <button className="admin-btn admin-btn-ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <button className="admin-btn admin-btn-ghost" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
