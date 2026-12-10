import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Copy, ExternalLink, Link2, Pencil, Power, PowerOff, RefreshCw, Search, Trash2, WifiOff, X } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { useAuth } from "@/contexts/AdminAuthContext";
import { reportAdminError } from "@/lib/adminErrorToast";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";
import { comboShareUrl, statusChangeText, statusRefusedText, visibilityOf } from "@/lib/combos";
import { COMBOS_PER_PAGE, comboNeeds, comboNotes, filterCombos, filtersFromParams, paramsFromFilters, sortCombos, type ListFilters, type SortKey, type StatusFilter } from "@/lib/comboManage";
import { useOnline } from "@/hooks/useOnline";
import { STAFF_ADDRESSES } from "@/config/staff";
import { isTestHost } from "@/lib/apiHost";
import { ApiError } from "@/services/adminApi";
import { ComboHostTools } from "@/components/admin/combos/ComboHostTools";
import { VisibilityChip } from "@/components/admin/combos/VisibilityChip";
import { ComboThumb } from "@/components/admin/combos/ComboThumb";

function dateText(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "none";
}

function timeText(d: Date) {
  return d.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function shopOrigin(): string {
  const test = typeof window !== "undefined" && isTestHost(window.location.hostname);
  return test ? STAFF_ADDRESSES.testShopUrl : STAFF_ADDRESSES.shopUrl;
}

const btn: React.CSSProperties = { minHeight: 36, padding: "4px 10px", fontSize: 12 };

function AdminCombosIndexPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [rows, setRows] = useState<AdminCombo[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloading, setReloading] = useState(false);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const online = useOnline();
  // Search and filters live in the address, so Back and a reload keep them.
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const { status, q, kind, type, sort, page } = filters;
  const setFilters = (patch: Partial<ListFilters>) =>
    setParams(paramsFromFilters({ ...filters, page: 0, ...patch }), { replace: true });
  const setPage = (n: number) => setFilters({ page: n });

  // Reloads the list only (not the site). The rows on screen stay while it runs, and stay if it fails.
  const load = useCallback(async () => {
    setReloading(true);
    try {
      setRows(await adminComboApi.list());
      setLoadedAt(new Date());
    } catch (e) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) toast.error("You are offline. The list will reload when the connection returns.");
      else reportAdminError(e, "Failed to load combos");
    } finally {
      setLoading(false);
      setReloading(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // Back online: bring the list up to date by itself.
  useEffect(() => {
    const back = () => { void load(); };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [load]);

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
  const clear = () => setParams(new URLSearchParams(), { replace: true });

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
    <AdminLayout title="Combos" actionLabel="New combo" onAction={() => navigate("/admin/combos/new")} onReload={load} hideHeaderSearch>
      {/* One column the width of the screen: the wide table scrolls inside its own box instead of pushing the search off screen. */}
      <div className="admin-page-stack" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
        {!online && (
          <div role="status" data-testid="offline-note" className="admin-panel" style={{ padding: "10px 12px", display: "flex", gap: 8, alignItems: "center", borderLeft: "4px solid #b45309", fontSize: 13 }}>
            <WifiOff size={16} aria-hidden="true" />
            <span>You are offline. This list is as it was{loadedAt ? ` at ${timeText(loadedAt)}` : ""}. It reloads by itself when the connection returns; switching on, copying and deleting wait until then.</span>
          </div>
        )}
        <div className="admin-panel" data-testid="combo-toolbar" style={{ padding: 12, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <div data-admin-search-input style={{ position: "relative", flex: "1 1 260px", minWidth: 0 }}>
              <Search size={15} aria-hidden="true" style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--admin-muted)" }} />
              <input type="search" className="admin-input" style={{ width: "100%", minHeight: 40, paddingLeft: 32, paddingRight: q ? 32 : 12 }}
                placeholder="Search combos by name, link, kind of business or product" aria-label="Search combos"
                value={q} onChange={(e) => setFilters({ q: e.target.value })} />
              {q && (
                <button type="button" onClick={() => setFilters({ q: "" })} aria-label="Clear search"
                  style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", width: 32, height: 32, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "transparent", border: 0, cursor: "pointer", color: "var(--admin-muted)" }}>
                  <X size={15} />
                </button>
              )}
            </div>
            <button type="button" className="admin-btn admin-btn-ghost" data-testid="reload-list" style={{ minHeight: 40 }} disabled={reloading || !online}
              title={online ? "Get the latest combos without reloading the site" : "Waits for the connection"} onClick={() => void load()}>
              <RefreshCw size={14} aria-hidden="true" style={{ animation: reloading ? "admin-spin 0.8s linear infinite" : "none" }} /> {reloading && !loading ? "Reloading…" : "Reload list"}
            </button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <select className="admin-select" style={{ flex: "1 1 180px", maxWidth: 260, minHeight: 38 }} aria-label="Kind of business" value={kind} onChange={(e) => setFilters({ kind: e.target.value })}>
              <option value="">All kinds of business</option>
              {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
            <select className="admin-select" style={{ flex: "1 1 140px", maxWidth: 200, minHeight: 38 }} aria-label="Type" value={type} onChange={(e) => setFilters({ type: e.target.value })}>
              <option value="">All types</option>
              <option value="FIXED">Fixed</option>
              <option value="FLEXIBLE">Editable</option>
            </select>
            <select className="admin-select" style={{ flex: "1 1 140px", maxWidth: 200, minHeight: 38 }} aria-label="Sort" value={sort} onChange={(e) => setFilters({ sort: e.target.value as SortKey })}>
              <option value="newest">Newest first</option>
              <option value="name">Name A to Z</option>
              <option value="status">By status</option>
            </select>
          </div>
          <div role="group" aria-label="Status" style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            {chips.map(([key, label]) => (
              <button key={key} type="button" data-testid={`chip-${key}`} aria-pressed={status === key}
                className={`admin-btn ${status === key ? "admin-btn-primary" : "admin-btn-ghost"}`}
                onClick={() => setFilters({ status: key })}>
                {label} ({counts[key]})
              </button>
            ))}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", fontSize: 12.5, color: "var(--admin-muted)" }} aria-live="polite">
            <span data-testid="combo-count">
              {loading ? "Loading…" : filtering ? `Showing ${visible.length} of ${rows.length} combos` : `${rows.length} combos`}
              {loadedAt && !loading ? `, loaded at ${timeText(loadedAt)}` : ""}
            </span>
            {(filtering || sort !== "newest") && <button type="button" className="admin-btn admin-btn-ghost" style={{ minHeight: 32, padding: "4px 10px", fontSize: 12 }} onClick={clear}>Clear search and filters</button>}
          </div>
        </div>
        <ComboHostTools onChanged={() => void load()} />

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
              No combos match{q ? ` "${q}"` : ""}.{" "}
              <button className="admin-btn admin-btn-ghost" onClick={clear}>Clear search and filters</button>
            </div>
          </div>
        ) : (
          <div className="admin-panel" data-admin-table-scroll style={{ overflowX: "auto" }}>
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
                            <button className="admin-btn admin-btn-primary" style={btn} disabled={!online || busy || needs.length > 0}
                              title={needs.length > 0 ? needs.join("\n") : "Switch this combo on"} onClick={() => void switchTo(c, "ON")}>
                              <Power size={13} /> Switch ON
                            </button>
                          )}
                          {on && (
                            <button className="admin-btn admin-btn-ghost" style={btn} disabled={!online || busy} onClick={() => void switchTo(c, "OFF")}>
                              <PowerOff size={13} /> Switch OFF
                            </button>
                          )}
                          {on && (
                            <a className="admin-btn admin-btn-ghost" style={{ ...btn, display: "inline-flex", alignItems: "center", gap: 4 }}
                              href={comboShareUrl(shopOrigin(), c.slug)} target="_blank" rel="noreferrer"><ExternalLink size={13} /> View</a>
                          )}
                          <button className="admin-btn admin-btn-ghost" style={btn} onClick={() => void copyLink(c)}><Link2 size={13} /> Copy link</button>
                          <button className="admin-btn admin-btn-ghost" style={btn} disabled={!online || busy} onClick={() => void copyCombo(c)}><Copy size={13} /> Copy combo</button>
                          {isAdmin && !on && (
                            <button className="admin-btn admin-btn-danger" style={btn} disabled={!online || busy} onClick={() => void remove(c)}><Trash2 size={13} /> Delete</button>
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
