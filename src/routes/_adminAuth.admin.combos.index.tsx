import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, ExternalLink, Link2, Pencil, Power, PowerOff, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { useAuth } from "@/contexts/AdminAuthContext";
import { reportAdminError } from "@/lib/adminErrorToast";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";
import { comboShareUrl, statusChangeText, statusRefusedText, visibilityOf } from "@/lib/combos";
import { COMBOS_PER_PAGE, comboNeeds, comboNotes, filterCombos, sortCombos, type SortKey, type StatusFilter } from "@/lib/comboManage";
import { STAFF_ADDRESSES } from "@/config/staff";
import { isTestHost } from "@/lib/apiHost";
import { ApiError } from "@/services/adminApi";
import { ComboHostTools } from "@/components/admin/combos/ComboHostTools";
import { VisibilityChip } from "@/components/admin/combos/VisibilityChip";
import { ComboThumb } from "@/components/admin/combos/ComboThumb";

function dateText(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "none";
}

function shopOrigin(): string {
  const test = typeof window !== "undefined" && isTestHost(window.location.hostname);
  return test ? STAFF_ADDRESSES.testShopUrl : STAFF_ADDRESSES.shopUrl;
}

const btn: React.CSSProperties = { minHeight: 32, padding: "4px 8px", fontSize: 12 };

function AdminCombosIndexPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [rows, setRows] = useState<AdminCombo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [page, setPage] = useState(0);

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

  const counts = useMemo(() => ({
    ALL: rows.length,
    ON: rows.filter((c) => c.status === "ON").length,
    DRAFT: rows.filter((c) => c.status === "DRAFT").length,
    OFF: rows.filter((c) => c.status === "OFF").length,
  }), [rows]);
  const kinds = useMemo(() => Array.from(new Set(rows.map((c) => c.businessKindName).filter((k): k is string => !!k))).sort(), [rows]);
  const visible = useMemo(() => sortCombos(filterCombos(rows, { status, q, kind, type }), sort), [rows, status, q, kind, type, sort]);
  const totalPages = Math.max(1, Math.ceil(visible.length / COMBOS_PER_PAGE));
  const pageNo = Math.min(page, totalPages - 1);
  const shown = visible.slice(pageNo * COMBOS_PER_PAGE, (pageNo + 1) * COMBOS_PER_PAGE);
  const filtering = !!(q || kind || type || status !== "ALL");
  const clear = () => { setQ(""); setKind(""); setType(""); setStatus("ALL"); setSort("newest"); setPage(0); };

  async function switchTo(c: AdminCombo, target: "ON" | "OFF") {
    const ask = target === "ON"
      ? `Switch ${c.name} on? Customers will see it now.`
      : `Switch ${c.name} off? Customers will stop seeing it and carts holding it will be told.`;
    if (!window.confirm(ask)) return;
    setBusyId(c.id);
    try {
      const r = await adminComboApi.setStatus(c.id, target);
      const text = statusChangeText(target, r);
      if (target === "OFF" || visibilityOf(r).state === "LIVE") toast.success(text); else toast.warning(text);
    } catch (e) {
      toast.error(statusRefusedText(target, e instanceof Error ? e.message : "Could not change the status."));
    } finally {
      setBusyId(null);
      await load();
    }
  }

  async function copyLink(c: AdminCombo) {
    const url = comboShareUrl(shopOrigin(), c.slug);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error(`Could not copy. The link is ${url}`);
    }
  }

  async function copyCombo(c: AdminCombo) {
    setBusyId(c.id);
    try {
      const made = await adminComboApi.copyCombo(c.id);
      toast.success("Copy made");
      navigate(`/admin/combos/${made.id}`);
    } catch (e) {
      reportAdminError(e, "Could not copy the combo");
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function remove(c: AdminCombo) {
    if (!window.confirm(`Delete ${c.name}? This cannot be undone.`)) return;
    setBusyId(c.id);
    try {
      await adminComboApi.deleteCombo(c.id);
      toast.success("Combo deleted");
    } catch (e) {
      if (e instanceof ApiError && (e.code === "COMBO_IS_ON" || e.code === "COMBO_HAS_ORDERS")) toast.error(e.message);
      else reportAdminError(e, "Delete failed");
    } finally {
      setBusyId(null);
      await load();
    }
  }

  const chips: Array<[StatusFilter, string]> = [["ALL", "All"], ["ON", "Live"], ["DRAFT", "Draft"], ["OFF", "Off"]];

  return (
    <AdminLayout title="Combos" actionLabel="New combo" onAction={() => navigate("/admin/combos/new")} onReload={load}>
      <div className="admin-page-stack">
        <ComboHostTools onChanged={() => void load()} />
        <div className="admin-toolbar" style={{ flexWrap: "wrap", justifyContent: "flex-start", gap: 8 }}>
          {chips.map(([key, label]) => (
            <button key={key} type="button" data-testid={`chip-${key}`} aria-pressed={status === key}
              className={`admin-btn ${status === key ? "admin-btn-primary" : "admin-btn-ghost"}`}
              onClick={() => { setStatus(key); setPage(0); }}>
              {label} ({counts[key]})
            </button>
          ))}
        </div>
        <div className="admin-panel admin-toolbar" data-admin-toolbar>
          <div data-admin-search-input style={{ position: "relative", flex: "0 1 auto", width: 320, maxWidth: "100%" }}>
            <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} />
            <input className="admin-input" style={{ width: "100%", paddingLeft: 30, paddingRight: q ? 28 : 12 }}
              placeholder="Search by name, link, kind of business…" aria-label="Search combos"
              value={q} onChange={(e) => { setPage(0); setQ(e.target.value); }} />
            {q && (
              <button type="button" onClick={() => { setQ(""); setPage(0); }} aria-label="Clear search"
                style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", background: "transparent", border: 0, cursor: "pointer", color: "var(--admin-muted)" }}>
                <X size={14} />
              </button>
            )}
          </div>
          <select className="admin-select" style={{ maxWidth: 220 }} aria-label="Kind of business" value={kind} onChange={(e) => { setPage(0); setKind(e.target.value); }}>
            <option value="">All kinds of business</option>
            {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <select className="admin-select" style={{ maxWidth: 180 }} aria-label="Type" value={type} onChange={(e) => { setPage(0); setType(e.target.value); }}>
            <option value="">All types</option>
            <option value="FIXED">Fixed</option>
            <option value="FLEXIBLE">Editable</option>
          </select>
          <select className="admin-select" style={{ maxWidth: 180 }} aria-label="Sort" value={sort} onChange={(e) => { setPage(0); setSort(e.target.value as SortKey); }}>
            <option value="newest">Newest</option>
            <option value="name">Name A-Z</option>
            <option value="status">Status</option>
          </select>
          {(filtering || sort !== "newest") && <button type="button" className="admin-btn admin-btn-ghost" onClick={clear}>Clear</button>}
        </div>

        {loading ? (
          <div className="admin-panel" style={{ padding: 24 }}><div className="admin-empty">Loading combos…</div></div>
        ) : rows.length === 0 ? (
          <div className="admin-panel" style={{ padding: 24 }}>
            <div className="admin-empty">
              No combos yet. Make the first one.{" "}
              <button className="admin-btn admin-btn-primary" onClick={() => navigate("/admin/combos/new")}>New combo</button>
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div className="admin-panel" style={{ padding: 24 }}>
            <div className="admin-empty">
              No combos match.{" "}
              <button className="admin-btn admin-btn-ghost" onClick={clear}>Clear</button>
            </div>
          </div>
        ) : (
          <div className="admin-panel" data-admin-table-scroll>
            <table className="admin-table">
              <thead>
                <tr><th></th><th>Name</th><th>Status</th><th>Customers see</th><th>Type</th><th>Kind of business</th><th>Percent off</th><th>Dates</th><th>Ready</th><th></th></tr>
              </thead>
              <tbody>
                {shown.map((c) => {
                  const needs = comboNeeds(c);
                  const notes = comboNotes(c);
                  const on = c.status === "ON";
                  const busy = busyId === c.id;
                  return (
                    <tr key={c.id} data-testid={`combo-row-${c.id}`}>
                      <td><ComboThumb name={c.name} pictureUrl={c.pictureUrl} imageUrls={c.imageUrls} productNames={c.items.map((i) => i.productName ?? "")} /></td>
                      <td><Link to={`/admin/combos/${c.id}`} className="underline">{c.name}</Link></td>
                      <td><span className={`admin-badge ${on ? "admin-badge-ok" : "admin-badge-muted"}`}>{c.status}</span></td>
                      <td style={{ minWidth: 220 }}><VisibilityChip combo={c} /></td>
                      <td>{c.mode === "FLEXIBLE" ? `Editable${c.minValue != null ? `, lowest KES ${c.minValue.toLocaleString()}` : ""}` : "Fixed"}</td>
                      <td>{c.businessKindName ?? "none"}</td>
                      <td>{c.percentOff}%</td>
                      <td style={{ whiteSpace: "nowrap" }}>{dateText(c.startsAt)} to {dateText(c.endsAt)}</td>
                      <td data-testid="combo-ready">
                        {on ? <span style={{ color: "#166534", fontWeight: 600 }}>Live</span>
                          : needs.length === 0 ? <span style={{ color: "#166534", fontWeight: 600 }}>Ready to switch on</span>
                          : <span style={{ color: "#92400e", fontWeight: 600 }} title={needs.join("\n")}>
                              Needs: {needs.slice(0, 2).join(" ")}{needs.length > 2 ? ` (+${needs.length - 2} more)` : ""}
                            </span>}
                        {notes.length > 0 && (
                          <div data-testid="combo-notes" style={{ fontSize: 11.5, color: "var(--admin-muted)", marginTop: 2 }} title={notes.join("\n")}>
                            Note: {notes[0]}{notes.length > 1 ? ` (+${notes.length - 1} more)` : ""}
                          </div>
                        )}
                      </td>
                      <td style={{ minWidth: 290, maxWidth: 340 }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          <button className="admin-btn admin-btn-ghost" style={btn} onClick={() => navigate(`/admin/combos/${c.id}`)}><Pencil size={13} /> Edit</button>
                          {!on && (
                            <button className="admin-btn admin-btn-primary" style={btn} disabled={busy || needs.length > 0}
                              title={needs.length > 0 ? needs.join("\n") : "Switch this combo on"} onClick={() => void switchTo(c, "ON")}>
                              <Power size={13} /> Switch ON
                            </button>
                          )}
                          {on && (
                            <button className="admin-btn admin-btn-ghost" style={btn} disabled={busy} onClick={() => void switchTo(c, "OFF")}>
                              <PowerOff size={13} /> Switch OFF
                            </button>
                          )}
                          {on && (
                            <a className="admin-btn admin-btn-ghost" style={{ ...btn, display: "inline-flex", alignItems: "center", gap: 4 }}
                              href={comboShareUrl(shopOrigin(), c.slug)} target="_blank" rel="noreferrer"><ExternalLink size={13} /> View</a>
                          )}
                          <button className="admin-btn admin-btn-ghost" style={btn} onClick={() => void copyLink(c)}><Link2 size={13} /> Copy link</button>
                          <button className="admin-btn admin-btn-ghost" style={btn} disabled={busy} onClick={() => void copyCombo(c)}><Copy size={13} /> Copy combo</button>
                          {isAdmin && !on && (
                            <button className="admin-btn admin-btn-danger" style={btn} disabled={busy} onClick={() => void remove(c)}><Trash2 size={13} /> Delete</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="admin-toolbar">
          <button className="admin-btn admin-btn-ghost" disabled={pageNo === 0} onClick={() => setPage(pageNo - 1)}>Previous</button>
          <span className="admin-label">Page {pageNo + 1} of {totalPages}</span>
          <button className="admin-btn admin-btn-ghost" disabled={pageNo + 1 >= totalPages} onClick={() => setPage(pageNo + 1)}>Next</button>
        </div>
      </div>
    </AdminLayout>
  );
}

export default AdminCombosIndexPage;
