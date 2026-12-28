import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { Forbidden } from "@/components/admin/Forbidden";
import { useAuth } from "@/contexts/AdminAuthContext";
import { reportAdminError } from "@/lib/adminErrorToast";
import {
  chuiApi, type ChuiLocker, type ChuiNextBooking, type ChuiParcelState, type ChuiTestPage, type ChuiTestStep,
} from "@/services/chuiApi";

const MOODS: [ChuiNextBooking, string][] = [
  ["ACCEPT", "Accept it"],
  ["REFUSE", "Refuse it"],
  ["NO_ANSWER_CREATED", "No answer, but the parcel was made"],
  ["NO_ANSWER_NOT_CREATED", "No answer, and no parcel was made"],
];

const STEPS: [ChuiTestStep, string][] = [
  ["ON_THE_WAY", "On the way"],
  ["IN_LOCKER", "In the locker"],
  ["TWO_DAYS_PASS", "2 days pass"],
  ["COLLECTED", "Collected"],
  ["NOT_COLLECTED", "Not collected, going back"],
  ["RETURNED", "Returned to us"],
  ["LOST", "Lost"],
];

/** The steps that make sense from each state. */
const ALLOWED: Partial<Record<ChuiParcelState, ChuiTestStep[]>> = {
  BOOKED: ["ON_THE_WAY", "IN_LOCKER", "LOST", "TWO_DAYS_PASS"],
  ON_THE_WAY: ["IN_LOCKER", "LOST"],
  IN_LOCKER: ["COLLECTED", "NOT_COLLECTED", "TWO_DAYS_PASS", "LOST"],
  COMING_BACK: ["RETURNED", "LOST"],
  LOST: ["IN_LOCKER"],
};

function ChuiTestPageRoute() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <AdminLayout title="Chui Delivery Test"><Forbidden resource="the Chui Delivery test page" /></AdminLayout>;
  return <TestPage />;
}

function TestPage() {
  const [page, setPage] = useState<ChuiTestPage | null>(null);
  const [failed, setFailed] = useState(false);
  const [lockers, setLockers] = useState<ChuiLocker[]>([]);
  const [lockerCode, setLockerCode] = useState("");
  const [made, setMade] = useState<{ id: string; reference: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const available = page?.available === true;

  useEffect(() => {
    chuiApi.testPage().then((p) => { setPage(p); setFailed(false); }).catch(() => setFailed(true));
  }, [reloadKey]);

  useEffect(() => {
    if (available) chuiApi.lockers().then(setLockers).catch((err) => reportAdminError(err, "Failed to load lockers"));
  }, [available, reloadKey]);

  async function act(run: () => Promise<void>) {
    setBusy(true);
    try {
      await run();
    } catch (err) {
      reportAdminError(err, "Chui Delivery test");
    } finally {
      setBusy(false);
    }
  }

  const update = (run: () => Promise<ChuiTestPage>) => void act(async () => setPage(await run()));

  return (
    <AdminLayout title="Chui Delivery Test" onReload={() => setReloadKey((k) => k + 1)}>
      {!page && !failed ? (
        <div className="admin-empty">Loading…</div>
      ) : !page || !page.available ? (
        <div className="admin-empty">This page is not available here.</div>
      ) : (
        <div className="admin-page-stack">
          <div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Try the parcel lockers (pretend Chui)</h2>
            <p style={{ margin: "4px 0 0", fontSize: 13 }}>Nothing real is sent to Chui from this page.</p>
          </div>

          <div className="admin-panel" style={{ padding: 16, display: "grid", gap: 8, justifyItems: "start" }}>
            <b>1. Make a test order</b>
            <select aria-label="Locker" className="admin-input" value={lockerCode} onChange={(e) => setLockerCode(e.target.value)}>
              <option value="">Any locker</option>
              {lockers.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
            </select>
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              disabled={busy}
              onClick={() => void act(async () => {
                setMade(await chuiApi.makeTestOrder(lockerCode || null));
                toast.success("Test order made");
              })}
            >
              Make test order
            </button>
            {made && (
              <p style={{ margin: 0, fontSize: 13 }}>
                <Link to={`/admin/orders/${made.id}`} style={{ textDecoration: "underline" }}>{made.reference}</Link>
                : pack it, mark it ready, then book the parcel on the order.
              </p>
            )}
          </div>

          <div className="admin-panel" style={{ padding: 16, display: "grid", gap: 6, justifyItems: "start", fontSize: 13 }}>
            <b>2. What should happen to the next booking?</b>
            {MOODS.map(([value, label]) => (
              <label key={value} style={{ display: "flex", gap: 8 }}>
                <input type="radio" name="mood" checked={page.nextBooking === value} disabled={busy} onChange={() => update(() => chuiApi.setTestMood(value, page.down))} />
                {label}
              </label>
            ))}
            <label style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <input type="checkbox" role="switch" checked={page.down} disabled={busy} onChange={(e) => update(() => chuiApi.setTestMood(page.nextBooking ?? "ACCEPT", e.target.checked))} />
              Chui is down
            </label>
          </div>

          <div className="admin-panel" style={{ padding: 16 }}>
            <b>3. Move a parcel</b>
            <div style={{ overflowX: "auto", margin: "8px 0" }}>
              <table className="admin-table">
                <thead><tr><th>Order</th><th>State</th><th>Our number</th><th>Steps</th></tr></thead>
                <tbody>
                  {page.parcels.map(({ orderReference, parcel }) => (
                    <tr key={parcel.id}>
                      <td>
                        <Link to={`/admin/orders/${parcel.orderId}`} style={{ textDecoration: "underline" }}>{orderReference ?? "Order"}</Link>
                      </td>
                      <td>{parcel.stateLabel}</td>
                      <td>{parcel.ourNumber}</td>
                      <td style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {STEPS.map(([step, label]) => (
                          <button
                            key={step}
                            type="button"
                            className="admin-btn admin-btn-ghost"
                            style={{ fontSize: 11, padding: "2px 8px" }}
                            disabled={busy || !ALLOWED[parcel.state]?.includes(step)}
                            onClick={() => update(() => chuiApi.testStep(parcel.id, step))}
                          >
                            {label}
                          </button>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {page.parcels.length === 0 && <div className="admin-empty">No parcels yet.</div>}
            </div>
            <button type="button" className="admin-btn admin-btn-ghost" disabled={busy} onClick={() => update(chuiApi.testCheckNow)}>
              Check all parcels now
            </button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export default ChuiTestPageRoute;
