// The delivery charge of a credit order: paid by M-Pesa before Moments gets the order, never part of
// the credit. The state comes from the store (po.deliveryPayment), so it survives a reload. While a
// prompt may be on a phone, or we don't know whether one was sent, there is no button to send another.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Smartphone } from "lucide-react";

import { ErrorText, Field, Muted, Pill, PortalButton, portalColors as c } from "./portalUi";
import { restaurantApi, RestaurantApiError, type PoDetail } from "@/services/restaurantApi";
import { actionAllowed, dateTime, kes } from "@/lib/restaurantPortal";

const POLL_MS = 4000;
const SLOW_POLL_MS = 15_000;
const FAST_FOR_MS = 120_000;
/** The store lets no second prompt go out for two minutes; after that a settled answer can be trusted. */
const UNSURE_FOR_MS = 120_000;
/** The store's UNANSWERED_AFTER: only after this does it give up on a prompt M-Pesa never answered. */
const GIVEN_UP_AFTER_MS = 25 * 3600_000;

export function DeliveryPayNow({
  po,
  defaultPhone,
  onFresh,
}: {
  po: PoDetail;
  defaultPhone: string;
  onFresh: (po: PoDetail) => void;
}) {
  const payment = po.deliveryPayment;
  const [phone, setPhone] = useState(defaultPhone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Set when we don't know whether the prompt was sent. */
  const [unsure, setUnsure] = useState<{ at: number; tries: number } | null>(null);
  const [notSent, setNotSent] = useState(false);
  const sending = useRef(false);
  const fresh = useRef(onFresh);
  fresh.current = onFresh;

  const status = payment?.status;
  const awaiting = po.stage === "AWAITING_DELIVERY_PAYMENT";
  const watching = awaiting && (status === "PENDING" || !!unsure);

  /** Reads the PO again quietly: a failed read changes nothing on the page. */
  async function reread(): Promise<PoDetail | null> {
    try {
      const next = await restaurantApi.purchaseOrder(po.orderId);
      fresh.current(next);
      return next;
    } catch {
      return null;
    }
  }

  useEffect(() => {
    if (!watching) return;
    let stopped = false;
    let timer = 0;
    const started = Date.now();
    const tick = async () => {
      const next = (await reread())?.deliveryPayment;
      if (stopped) return;
      if (next && unsure) {
        const settled = next.status !== "UNPAID" || next.tries.length > unsure.tries;
        if (settled || Date.now() - unsure.at >= UNSURE_FOR_MS) setUnsure(null);
      }
      timer = window.setTimeout(
        () => void tick(),
        Date.now() - started > FAST_FOR_MS ? SLOW_POLL_MS : POLL_MS,
      );
    };
    timer = window.setTimeout(() => void tick(), POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
    // reread only uses the order id and a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watching, unsure, po.orderId]);

  // A cancelled or moved-on order with nothing tried has nothing to say here.
  if (!payment || (!awaiting && status === "UNPAID" && payment.tries.length === 0)) return null;

  const amount = kes(payment.amount);
  const last = payment.tries[0];
  const neverAnswered =
    status === "PENDING" && !!last && Date.now() - new Date(last.at).getTime() > GIVEN_UP_AFTER_MS;
  const open = awaiting && (status === "UNPAID" || neverAnswered) && !unsure;
  const mayPay = actionAllowed(po.actions, "PAY_DELIVERY", false) && !po.changeUnderReview;
  const failed =
    status === "UNPAID" && !unsure && (last?.status === "FAILED" || last?.status === "CANCELLED");
  const earlier = payment.tries;

  async function send() {
    if (sending.current || !payment) return;
    if (phone.replace(/\D/g, "").length < 9) {
      setError("Enter the M-Pesa phone number to send the prompt to.");
      return;
    }
    sending.current = true;
    setBusy(true);
    setError(null);
    setNotSent(false);
    try {
      const next = await restaurantApi.payDelivery(po.orderId, phone.trim());
      fresh.current({ ...po, deliveryPayment: next });
      if (next.status === "UNPAID") setNotSent(true);
      if (next.status === "PAID") await reread();
    } catch (e) {
      const code = e instanceof RestaurantApiError ? e.status : 0;
      if (code >= 400 && code < 500 && code !== 408) {
        setError((e as Error).message);
        await reread();
      } else {
        setUnsure({ at: Date.now(), tries: payment.tries.length });
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="h-delivery-pay"
      className="rounded-[14px] border-2 bg-white p-4"
      style={{ borderColor: awaiting && status !== "PAID" ? c.gold : c.line }}
    >
      <h2 id="h-delivery-pay" className="text-[18px] font-bold">
        {status === "PAID" ? "Delivery charge paid" : awaiting ? "Pay for delivery" : "Delivery charge"} · {amount}
      </h2>

      {status === "PAID" ? (
        <Muted className="mt-1">
          Thank you. Delivery is not part of your credit.
          {payment.tries.find((t) => t.receipt)?.receipt
            ? ` M-Pesa receipt ${payment.tries.find((t) => t.receipt)?.receipt}.`
            : ""}
        </Muted>
      ) : (
        awaiting && (
          <Muted className="mt-1">
            Moments gets your order once this is paid. Delivery is not part of your credit: you pay
            it by M-Pesa.
          </Muted>
        )
      )}

      {awaiting && status === "PENDING" && !neverAnswered && (
        <Box>
          <strong>Check your phone and enter your M-Pesa PIN</strong> to pay {amount}. This page
          updates by itself. Please do not pay again.
        </Box>
      )}
      {awaiting && unsure && status !== "PENDING" && status !== "PAID" && (
        <Box>
          <strong>We could not confirm whether the prompt was sent.</strong> Wait while we check,
          and do not pay again yet. If a prompt is on your phone, you can finish it.
        </Box>
      )}
      {open && neverAnswered && (
        <Box>
          <strong>M-Pesa never answered the last prompt.</strong> Check your M-Pesa messages first.
          If no money left your account, you can send a new prompt.
        </Box>
      )}
      {open && notSent && (
        <Box>
          <strong>The prompt was not sent.</strong> {last?.reason ?? "Please try again."}
        </Box>
      )}
      {open && failed && !notSent && (
        <Box>
          <strong>The last payment did not go through.</strong> {last?.reason ?? ""} You can try
          again.
        </Box>
      )}

      <div className="mt-2">
        <ErrorText>{error}</ErrorText>
      </div>

      {open &&
        (mayPay ? (
          <div className="mt-2 flex flex-col gap-3">
            <Field
              label="M-Pesa phone number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <PortalButton
              onClick={() => void send()}
              disabled={busy}
              className="min-h-[52px] text-[16px]"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              {busy ? "Sending…" : `Pay ${amount} by M-Pesa`}
            </PortalButton>
          </div>
        ) : (
          <Muted className="mt-2">
            {po.changeUnderReview
              ? "Payment waits while Moments reviews the change to this order."
              : "A head of your restaurant, or the person who placed this order, can pay it."}
          </Muted>
        ))}

      {earlier.length > 0 && (
        <div className="mt-3">
          <h3 className="text-[14px] font-bold">Payment tries</h3>
          <ul className="mt-1 flex flex-col gap-1.5 text-[13.5px]" aria-label="Payment tries">
            {earlier.map((t, i) => (
              <li key={`${t.at}-${i}`} className="list-none">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="tabular-nums">
                    {dateTime(t.at)}
                    {t.phone ? ` · ${t.phone}` : ""} · {kes(t.amount)}
                  </span>
                  <Pill tone={t.status === "PAID" ? "good" : t.status === "PENDING" ? "wait" : "bad"}>
                    {TRY_WORDS[t.status] ?? "Not paid"}
                  </Pill>
                </div>
                {(t.receipt || t.reason) && (
                  <div className="break-words" style={{ color: c.muted }}>
                    {t.receipt ? `Receipt ${t.receipt}` : t.reason}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const TRY_WORDS: Record<string, string> = {
  PENDING: "Waiting",
  PAID: "Paid",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

function Box({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="mt-3 rounded-[10px] p-3 text-[14px] leading-relaxed"
      style={{ background: "#FFF4D6", color: "#5A3E00" }}
    >
      {children}
    </p>
  );
}
