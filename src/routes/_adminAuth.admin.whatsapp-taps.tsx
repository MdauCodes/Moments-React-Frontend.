import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AdminLayout } from "@/layouts/AdminLayout";
import { reportAdminError } from "@/lib/adminErrorToast";
import { ksh } from "@/lib/comboSaving";
import { PERM } from "@/lib/permissions";
import { useRequirePermission } from "@/lib/useRequirePermission";
import { listContactTaps, setTapOutcome, type ContactTap } from "@/services/contactTapsApi";
import { tapLineText, type TapOutcome } from "@/services/orderConfirmApi";

const PAGE_SIZE = 50;
const MAX_DAYS = 92;
const DAY_MS = 24 * 60 * 60 * 1000;

const MARKS: [TapOutcome, string][] = [
  ["SOLD", "Sold"],
  ["NOT_SOLD", "Not sold"],
  ["NO_MESSAGE", "No message received"],
];

const CHANNELS: Record<string, string> = {
  META_PAID: "Facebook or Instagram ad",
  META_ORGANIC: "Facebook or Instagram page",
  META_UNTAGGED: "Facebook or Instagram",
  GOOGLE_ADS: "Google ad",
  OTHER_PAID: "Another ad",
  SEARCH_ORGANIC: "Google or other search",
  AI_ASSISTANT: "AI assistant",
  WHATSAPP: "WhatsApp link",
  EMAIL: "Email",
  REFERRAL: "Another website or referral",
  DIRECT: "Came straight to the shop",
};
const channelText = (c: string | null) => (c ? (CHANNELS[c] ?? c) : "Not known");

/** Today's date in Nairobi (or the day `daysAgo` before it) as yyyy-mm-dd. */
function nairobiDay(daysAgo = 0): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Nairobi" }).format(Date.now() - daysAgo * DAY_MS);
}
/** Midnight at the start of that day in Nairobi, which is always three hours ahead of UTC. */
const startOfDay = (day: string) => Date.parse(`${day}T00:00:00+03:00`);

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

function Items({ tap }: { tap: ContactTap }) {
  if (tap.items.length === 0) return <span style={{ color: "var(--admin-muted)" }}>Nothing recorded</span>;
  return (
    <ul>
      {tap.items.map((l, i) => (
        <li key={i}>
          {tapLineText(l)}: {l.lineTotalKes == null ? "price not known" : ksh(l.lineTotalKes)}
        </li>
      ))}
    </ul>
  );
}

function Value({ tap }: { tap: ContactTap }) {
  return (
    <>
      <b>{tap.valueKes == null ? "Not known" : ksh(tap.valueKes)}</b>
      {!tap.valueComplete && (
        <div style={{ fontSize: 11, color: "var(--admin-muted)" }}>part of the price is not known</div>
      )}
    </>
  );
}

function OrderLink({ tap }: { tap: ContactTap }) {
  if (!tap.orderReference) return <span style={{ color: "var(--admin-muted)" }}>No order yet</span>;
  return tap.orderId ? (
    <Link to={`/admin/orders/${tap.orderId}`}>{tap.orderReference}</Link>
  ) : (
    <span>{tap.orderReference}</span>
  );
}

function Marks({ tap, saving, failed, onMark }: {
  tap: ContactTap;
  saving: boolean;
  failed: boolean;
  onMark: (outcome: TapOutcome | null) => void;
}) {
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }} role="group" aria-label={`Mark for code ${tap.code}`}>
        {MARKS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`admin-btn ${tap.outcome === value ? "admin-btn-primary" : "admin-btn-ghost"}`}
            aria-pressed={tap.outcome === value}
            disabled={saving}
            onClick={() => onMark(value)}
          >
            {label}
          </button>
        ))}
        {tap.outcome && (
          <button type="button" className="admin-btn admin-btn-ghost" disabled={saving} onClick={() => onMark(null)}>
            Clear
          </button>
        )}
      </div>
      {tap.outcomeBy && (
        <div style={{ fontSize: 11, color: "var(--admin-muted)" }}>
          Marked by {tap.outcomeBy}
          {tap.outcomeAt ? `, ${when(tap.outcomeAt)}` : ""}
        </div>
      )}
      {failed && (
        <div role="alert" style={{ fontSize: 12, color: "var(--admin-danger, #b91c1c)" }}>
          The mark was not saved. Please try again.
        </div>
      )}
    </div>
  );
}

function WhatsAppTapsPage() {
  const allowed = useRequirePermission(PERM.ORDER_MANAGE_ALL);
  const [from, setFrom] = useState(() => nairobiDay(6));
  const [to, setTo] = useState(() => nairobiDay());
  const [outcome, setOutcome] = useState<TapOutcome | "NONE" | "">("");
  const [page, setPage] = useState(0);
  const [taps, setTaps] = useState<ContactTap[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const latest = useRef(0);

  const days = (startOfDay(to) - startOfDay(from)) / DAY_MS + 1;
  const rangeError = !(days >= 1)
    ? "Choose a start date that is not after the end date."
    : days > MAX_DAYS
      ? `Choose ${MAX_DAYS} days or fewer.`
      : null;

  const refresh = useCallback(async () => {
    if (!allowed) return;
    const run = ++latest.current;
    setFailed(new Set());
    setLoadError(false);
    if (rangeError) {
      setTaps([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await listContactTaps({
        from: new Date(startOfDay(from)).toISOString(),
        to: new Date(startOfDay(to) + DAY_MS).toISOString(),
        outcome,
        page,
        size: PAGE_SIZE,
      });
      if (run !== latest.current) return;
      // Marking can empty the last page of a filtered list: step back to one that has taps.
      const lastPage = Math.max(0, Math.ceil(res.total / PAGE_SIZE) - 1);
      if (page > lastPage) {
        setPage(lastPage);
        return;
      }
      setTaps(res.taps);
      setTotal(res.total);
    } catch (err) {
      if (run !== latest.current) return;
      setTaps([]);
      setTotal(0);
      setLoadError(true);
      reportAdminError(err, "Failed to load WhatsApp taps");
    } finally {
      if (run === latest.current) setLoading(false);
    }
  }, [allowed, from, to, outcome, page, rangeError]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function mark(tap: ContactTap, next: TapOutcome | null) {
    const change = (patch: ContactTap) => setTaps((list) => list.map((t) => (t.id === tap.id ? patch : t)));
    setSaving((s) => new Set(s).add(tap.id));
    setFailed((s) => new Set([...s].filter((x) => x !== tap.id)));
    change({ ...tap, outcome: next, outcomeBy: null, outcomeAt: null });
    try {
      change(await setTapOutcome(tap.id, next));
    } catch (err) {
      change(tap);
      setFailed((s) => new Set(s).add(tap.id));
      reportAdminError(err, "Failed to save the mark");
    } finally {
      setSaving((s) => new Set([...s].filter((x) => x !== tap.id)));
    }
  }

  if (!allowed) return null;

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const marks = (tap: ContactTap) => (
    <Marks tap={tap} saving={saving.has(tap.id)} failed={failed.has(tap.id)} onMark={(o) => void mark(tap, o)} />
  );
  const empty = loading ? "Loading…" : loadError ? "Could not load the taps. Please try again." : "No WhatsApp taps here";

  return (
    <AdminLayout title="WhatsApp taps" onReload={() => void refresh()}>
      <div className="admin-page-stack">
        <div className="admin-panel" style={{ padding: 14, display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
          <label className="admin-label">
            From
            <input type="date" className="admin-input" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(0); }} />
          </label>
          <label className="admin-label">
            To
            <input type="date" className="admin-input" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPage(0); }} />
          </label>
          <label className="admin-label">
            Mark
            <select className="admin-input" value={outcome} onChange={(e) => { setOutcome(e.target.value as TapOutcome | "NONE" | ""); setPage(0); }}>
              <option value="">All taps</option>
              <option value="NONE">Not marked</option>
              {MARKS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          {rangeError && <p role="alert" style={{ fontSize: 13 }}>{rangeError}</p>}
        </div>

        <div className="admin-panel">
          <div className="admin-section-heading" style={{ padding: "0 4px 10px" }}>
            <span>{total} tap{total === 1 ? "" : "s"}</span>
          </div>
          <div data-admin-table-scroll className="admin-hide-on-mobile-table">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Came from</th>
                  <th>Campaign</th>
                  <th>Page</th>
                  <th>Items</th>
                  <th>Value</th>
                  <th>Code</th>
                  <th>Order</th>
                  <th>Mark</th>
                </tr>
              </thead>
              <tbody>
                {loading || taps.length === 0 ? (
                  <tr>
                    <td colSpan={9}>
                      <div className="admin-empty">{empty}</div>
                    </td>
                  </tr>
                ) : (
                  taps.map((tap) => (
                    <tr key={tap.id}>
                      <td>{when(tap.clickedAt)}</td>
                      <td>{channelText(tap.channel)}</td>
                      <td>{tap.campaign ?? "None"}</td>
                      <td style={{ wordBreak: "break-all" }}>{tap.path ?? "Not known"}</td>
                      <td><Items tap={tap} /></td>
                      <td><Value tap={tap} /></td>
                      <td><b>{tap.code}</b></td>
                      <td><OrderLink tap={tap} /></td>
                      <td>{marks(tap)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* two elements: .admin-card-list sets display and would undo the hiding on wide screens */}
          <div className="admin-show-mobile">
          <div className="admin-card-list" style={{ marginTop: 8, padding: 12 }}>
            {loading || taps.length === 0 ? (
              <div className="admin-empty">{empty}</div>
            ) : (
              taps.map((tap) => (
                <div key={tap.id} className="admin-card" data-testid="tap-card">
                  <div className="admin-card-row">
                    <b>{tap.code}</b>
                    <span>{when(tap.clickedAt)}</span>
                  </div>
                  <div className="admin-card-row">
                    <span>{channelText(tap.channel)}</span>
                    <span style={{ color: "var(--admin-muted)" }}>{tap.campaign ?? ""}</span>
                  </div>
                  <div style={{ fontSize: 12, wordBreak: "break-all" }}>Page: {tap.path ?? "Not known"}</div>
                  <div style={{ fontSize: 12, margin: "6px 0" }}><Items tap={tap} /></div>
                  <div className="admin-card-row">
                    <div><Value tap={tap} /></div>
                    <OrderLink tap={tap} />
                  </div>
                  <div style={{ marginTop: 8 }}>{marks(tap)}</div>
                </div>
              ))
            )}
          </div>
          </div>

          {pages > 1 && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: "12px 4px" }}>
              <button type="button" className="admin-btn admin-btn-ghost" disabled={page <= 0 || loading} onClick={() => setPage((p) => Math.max(0, p - 1))}>
                Previous
              </button>
              <span style={{ fontSize: 12, color: "var(--admin-muted)" }}>Page {page + 1} of {pages}</span>
              <button type="button" className="admin-btn admin-btn-ghost" disabled={page >= pages - 1 || loading} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}

export default WhatsAppTapsPage;
