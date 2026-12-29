// What staff need so one delivery is not paid for twice: the TumaBoda balance and each order's
// booking tries. TumaBoda gives no list of charges, so balance changes are only a hint.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { formatKes } from "@/components/admin/commerceUi";
import {
  tumaBodaSettlementApi,
  type TumaBodaBookings,
  type TumaBodaBookingSummary,
} from "@/services/tumaBodaSettlementService";

const HINT = "The balance change is only a hint, because other bookings can happen at the same time.";
const flagged = (b: TumaBodaBookingSummary) => b.chargedTwice || b.needsCheck;

function Facts({ b }: { b: TumaBodaBookingSummary }) {
  return (
    <div style={{ fontSize: 13 }}>
      <div>
        Booked {b.bookedTries} {b.bookedTries === 1 ? "time" : "times"} · expected charge{" "}
        {formatKes(b.totalExpectedCharge)}
      </div>
      {b.chargedTwice && (
        <p style={{ margin: "4px 0 0", color: "#b91c1c", fontWeight: 700 }}>May have been charged twice</p>
      )}
      {b.needsCheck && (
        <p style={{ margin: "4px 0 0", color: "#b91c1c", fontWeight: 700 }}>
          TumaBoda did not answer: check with TumaBoda before booking again
        </p>
      )}
      {b.balanceNote && (
        <p style={{ margin: "4px 0 0" }}>
          TumaBoda balance around that try: {b.balanceNote}. {HINT}
        </p>
      )}
    </div>
  );
}

/**
 * On a staff order page. Action responses don't carry the booking facts, so the last ones seen for
 * this order are kept: a warning must not vanish because a button was pressed.
 */
export function TumaBodaBookingFacts({
  orderId,
  booking,
}: {
  orderId: string;
  booking?: TumaBodaBookingSummary | null;
}) {
  const seen = useRef<TumaBodaBookingSummary | null>(null);
  if (booking) seen.current = booking;
  const b = seen.current?.orderId === orderId ? seen.current : null;
  if (!b) return null;
  return (
    <div style={{ marginTop: 10 }} data-testid="tumaboda-booking">
      <div className="admin-label">TumaBoda booking</div>
      <div style={{ marginTop: 4 }}>
        <Facts b={b} />
      </div>
    </div>
  );
}

export function TumaBodaBookingsPanel() {
  const [data, setData] = useState<TumaBodaBookings | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setData(await tumaBodaSettlementApi.getBookings());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const orders = [...(data?.orders ?? [])].sort((a, b) => Number(flagged(b)) - Number(flagged(a)));

  return (
    <div className="admin-panel" style={{ padding: 16 }} aria-label="TumaBoda bookings">
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>TumaBoda bookings</h2>
      {data && (
        <p style={{ margin: "8px 0 0" }}>
          TumaBoda balance:{" "}
          <b>{data.spendable == null ? "could not be read" : formatKes(data.spendable)}</b>
          <span style={{ fontSize: 12, color: "var(--admin-muted)" }}>
            {" "}· checked {new Date(data.readAt).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}
          </span>
        </p>
      )}
      <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--admin-muted)" }}>{HINT}</p>
      {failed && (
        <p role="alert" style={{ margin: "8px 0 0", color: "#b91c1c", fontSize: 13 }}>
          Couldn't load the bookings. Please try again.
        </p>
      )}
      <button type="button" className="admin-btn" style={{ minHeight: 44, marginTop: 8 }} disabled={loading} onClick={() => void load()}>
        {loading ? "Checking…" : "Refresh bookings"}
      </button>
      {data && orders.length === 0 && <p style={{ fontSize: 13 }}>No booking tries yet.</p>}
      <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
        {orders.map((b) => (
          <li key={b.orderId} data-testid="booking-row" style={{ borderTop: "1px solid rgba(0,0,0,0.1)", padding: "8px 0" }}>
            <Link
              to={`/admin/orders/${b.orderId}`}
              style={{ display: "inline-flex", alignItems: "center", minHeight: 44, fontWeight: 700 }}
            >
              {b.orderReference}
            </Link>
            <Facts b={b} />
          </li>
        ))}
      </ul>
    </div>
  );
}
