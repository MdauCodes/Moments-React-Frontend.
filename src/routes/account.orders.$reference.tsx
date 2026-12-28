import { OutsideHoursNotice } from "@/components/OutsideHoursNotice";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Package, MapPin, Phone, Mail, RotateCcw, ShoppingBag, CheckCircle2, Clock, Truck, AlertCircle, Undo2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { DashboardPageShell } from "@/components/dashboard/DashboardPageShell";
import { PrintReceipt } from "@/components/PrintReceipt";
import { RefundForm } from "@/components/RefundForm";
import { CancelOrderForm } from "@/components/CancelOrderForm";
import { RefundRequestCard } from "@/components/RefundRequestCard";
import { OrderReviewForm } from "@/components/OrderReviewForm";
import { orderStore, type CustomerOrder } from "@/services/orderStore";
import { customerStatusLabel } from "@/lib/orderStatusV2";
import { LockerNote } from "@/components/orders/LockerNote";
import { refundStore, refundEligibility, cancelOption, type RefundRequest } from "@/services/refundStore";
import { orderReviewStore, type OrderReview } from "@/services/orderReviewStore";
import { useCart } from "@/contexts/CartContext";
import { groupOrderLines, orderSavings } from "@/lib/combos";
import { cloudinaryOptimized } from "@/lib/cloudinaryImage";
import { GoogleReviewPrompt } from "@/components/GoogleReviewPrompt";
import { ComplaintSection, parseHelp } from "@/components/orders/ComplaintForm";
import { ResolutionReceipts } from "@/components/orders/ResolutionReceipts";



function fmt(n: number) {
  return new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(n);
}

function statusIcon(status: string) {
  if (status === "DELIVERED") return CheckCircle2;
  if (status === "DISPATCHED") return Truck;
  if (status === "CANCELLED" || status === "REFUNDED") return AlertCircle;
  return Clock;
}

function statusTone(status: string) {
  if (status === "DELIVERED" || status === "PAID") return "bg-accent/15 text-accent";
  if (status === "CANCELLED" || status === "REFUNDED") return "bg-destructive/15 text-destructive";
  return "bg-secondary text-foreground";
}

function OrderDetailPage() {
  const { reference } = useParams();
  const { addItem, waitingOrder } = useCart();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const help = parseHelp(searchParams.get("help"));
  const refundRef = useRef<HTMLDivElement>(null);
  const [order, setOrder] = useState<CustomerOrder | null | undefined>(undefined);
  const [refund, setRefund] = useState<RefundRequest | null>(null);
  const [refundLoaded, setRefundLoaded] = useState(false);
  const [showRefundForm, setShowRefundForm] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [orderReview, setOrderReview] = useState<OrderReview | null>(null);
  const [showReviewForm, setShowReviewForm] = useState(false);

  useEffect(() => {
    orderStore.getMine(reference ?? "").then((res) => setOrder(res.order));
    setRefundLoaded(false);
    refundStore.getForOrder(reference ?? "").then(setRefund).catch(() => setRefund(null)).finally(() => setRefundLoaded(true));
    orderReviewStore.getForOrder(reference ?? "").then(setOrderReview);
  }, [reference]);

  const StatusIcon = useMemo(() => statusIcon(order?.status ?? ""), [order?.status]);
  const eligibility = useMemo(() => order ? refundEligibility(order) : { eligible: false }, [order]);
  const cancel = useMemo(() => (order ? cancelOption(order) : ({ kind: "none" } as const)), [order]);

  // help=return from an order email: open the refund form once the order and any existing request are in.
  useEffect(() => {
    // Wait for the refund lookup: opening early could let a duplicate request be sent.
    if (help !== "return" || !order || !refundLoaded) return;
    if (!refund && refundEligibility(order).eligible) setShowRefundForm(true);
    refundRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [help, order, refund, refundLoaded]);

  if (order === undefined) {
    return (
      <DashboardPageShell>
        <section className="mx-auto max-w-4xl px-5 py-16 text-center text-sm text-muted-foreground">Loading…</section>
      </DashboardPageShell>
    );
  }

  if (order === null) {
    return <Navigate to="/account/orders" replace />;
  }

  async function handleReorder() {
    if (!order) return;
    // The store adds re-ordered items straight to a cart: not while another order waits for payment (lib/checkoutResume).
    if (waitingOrder) {
      toast.error(`Order ${waitingOrder.orderRef} is waiting for payment. Pay for it, or cancel it, before re-ordering.`);
      navigate("/checkout");
      return;
    }
    setReordering(true);
    const res = await orderStore.reorder(order.reference);
    if (res.ok) {
      toast.success("Items added to cart");
      navigate("/cart");
    } else {
      // Fallback: add locally
      for (const it of order.items) {
        if (!(await addItem({
          productId: it.productId,
          productName: it.productName,
          primaryImageUrl: it.primaryImageUrl,
          size: it.size,
          material: it.material,
          finish: it.finish,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        }))) { setReordering(false); return; }
      }
      toast.success("Items added to cart");
      navigate("/cart");
    }
    setReordering(false);
  }

  /** Only offered while nothing has been paid — a paid order is cancelled by asking us instead. */
  async function handleCancelNow() {
    if (!order) return;
    if (!window.confirm(`Cancel order ${order.reference}? You haven't paid for it yet, so there's nothing to refund. This can't be undone.`)) return;
    setCancelling(true);
    try {
      await orderStore.cancelUnpaid(order.reference);
      toast.success("Order cancelled");
      const res = await orderStore.getMine(order.reference);
      if (res.order) setOrder(res.order);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't cancel this order.");
    } finally {
      setCancelling(false);
    }
  }

  const savings = orderSavings({ ...order, shippingFee: order.fulfillmentType === "MANUAL_DELIVERY" || order.fulfillmentType === "PICKUP" ? 0 : order.shippingFee }, order.items);

  return (
    <DashboardPageShell>
      <section className="mx-auto max-w-5xl px-5 py-12 lg:px-8 lg:py-16">
        <Link to="/account/orders" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3 w-3" /> All orders
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] text-accent">Order</p>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl">{order.reference}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Placed {new Date(order.createdAt).toLocaleString("en-KE")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${statusTone(order.status)}`}>
              <StatusIcon className="h-3.5 w-3.5" />{" "}
              {customerStatusLabel(order.fulfillmentType, order.statusV2) ?? order.status.replace(/_/g, " ")}
            </span>
            <PrintReceipt order={order} />
            <button onClick={handleReorder} disabled={reordering} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              <RotateCcw className="h-3.5 w-3.5" /> {reordering ? "Adding…" : "Re-order"}
            </button>
          </div>
        </div>

        <OutsideHoursNotice message={order.outsideHoursMessage} className="mt-6" />
        <LockerNote order={order} />

        <div ref={refundRef}>
          {help === "return" && !eligibility.eligible && !refund && (
            <p className="mt-3 text-sm text-muted-foreground" data-testid="return-not-eligible">
              A return can't be requested for this order: {("reason" in eligibility && eligibility.reason) || "it isn't eligible"}.
            </p>
          )}
        </div>

        {refund && <RefundRequestCard request={refund} total={order.total} />}
        <ResolutionReceipts
          receipts={order.resolutionReceipts}
          download={(id) => orderStore.downloadResolutionReceipt(order.reference, id)}
        />

        {/* Same understated treatment as the refund link below. Unpaid: cancelled on the spot.
            Paid: a request our team answers, since refunds are always sent by hand. */}
        {cancel.kind === "direct" && (
          <button
            onClick={() => void handleCancelNow()}
            disabled={cancelling}
            className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground underline hover:text-foreground disabled:opacity-60"
          >
            <XCircle className="h-3 w-3" /> {cancelling ? "Cancelling…" : "Changed your mind? Cancel this order"}
          </button>
        )}
        {cancel.kind === "request" && (!refund || refund.status === "REJECTED") && !showCancelForm && (
          <button
            onClick={() => setShowCancelForm(true)}
            className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground underline hover:text-foreground"
          >
            <XCircle className="h-3 w-3" /> Need to cancel? Ask us to cancel this order and refund you
          </button>
        )}
        {showCancelForm && (
          <CancelOrderForm
            total={order.total}
            onCancel={() => setShowCancelForm(false)}
            onSubmit={async (reason) => {
              const request = await refundStore.submitCancellation(order, reason);
              setRefund(request);
              setShowCancelForm(false);
              toast.success("Cancellation request sent — we'll reply within 2 business days.");
            }}
          />
        )}

        {/* Deliberately understated — findable, not a bold header action. Most orders never need
            this, and the ones that do are already looking for it (via the status/tracking above). */}
        {eligibility.eligible && !refund && !showRefundForm && (
          <button
            onClick={() => setShowRefundForm(true)}
            className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground underline hover:text-foreground"
          >
            <Undo2 className="h-3 w-3" /> Something wrong with this order? Ask for a replacement or store credit
          </button>
        )}

        {showRefundForm && !refund && (
          <RefundForm
            onCancel={() => setShowRefundForm(false)}
            orderItems={order.items}
            onSubmit={async (reason, desiredAction, items) => {
              if (!order) return;
              const { request } = await refundStore.submit(order, { reason, desiredAction, ...(items.length ? { items } : {}) });
              setRefund(request);
              setShowRefundForm(false);
              toast.success("Return request submitted. We'll respond within 2 business days.");
            }}
            daysRemaining={eligibility.daysRemaining ?? 14}
          />
        )}

        {order.status === "DELIVERED" && orderReview && (
          <div className="mt-4 rounded-xl border border-border bg-card p-4 text-sm">
            <p className="font-semibold">Thanks for your feedback on this order</p>
            <div className="mt-1 flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={n <= orderReview.rating ? "text-accent" : "text-foreground/20"}>★</span>
              ))}
            </div>
            {orderReview.comment && <p className="mt-1 text-xs text-muted-foreground">{orderReview.comment}</p>}
          </div>
        )}

        {order.status === "DELIVERED" && !orderReview && !showReviewForm && (
          <button
            onClick={() => setShowReviewForm(true)}
            className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground underline hover:text-foreground"
          >
            Rate your order & delivery experience
          </button>
        )}

        {order.status === "DELIVERED" && (
          <GoogleReviewPrompt initialComment={orderReview?.comment ?? ""} />
        )}

        {showReviewForm && (
          <OrderReviewForm
            onCancel={() => setShowReviewForm(false)}
            onSubmit={async (rating, comment) => {
              if (!order) return;
              const review = await orderReviewStore.submit(order.reference, { rating, comment: comment || undefined });
              setOrderReview(review);
              setShowReviewForm(false);
              toast.success("Thanks for your feedback!");
            }}
          />
        )}

        <ComplaintSection
          reference={order.reference}
          auth={{ kind: "account" }}
          orderItems={order.items}
          defaultOpen={help === "problem"}
          scrollOnOpen={help === "problem"}
        />

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-lg">Items</h2>
              <ul className="mt-4 divide-y divide-border">
                {groupOrderLines(order.items).map((g) => g.combo ? (
                  <li key={g.key} className="py-4" data-testid="order-combo">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-semibold">{g.combo.name} <span className="text-sm font-normal text-muted-foreground">(combo)</span></p>
                      <p className="font-semibold">{fmt(g.lines.reduce((a, l) => a + l.item.lineTotal, 0))}</p>
                    </div>
                    <ul className="mt-2 space-y-2 border-l-2 border-accent/40 pl-3">
                      {g.lines.map(({ item: it, index }) => (
                        <li key={index} className="flex items-center gap-3">
                          <img src={cloudinaryOptimized(it.primaryImageUrl, 150)} alt={it.productName} className="h-12 w-12 rounded-lg object-cover" />
                          <div className="flex-1">
                            <p className="text-sm font-medium">{it.productName}</p>
                            <p className="text-xs text-muted-foreground">Qty {it.quantity.toLocaleString()} × {fmt(it.unitPrice)}</p>
                          </div>
                          <p className="text-sm">{fmt(it.lineTotal)}</p>
                        </li>
                      ))}
                    </ul>
                  </li>
                ) : g.lines.map(({ item: it, index }) => (
                  <li key={index} className="flex items-center gap-4 py-4">
                    <img src={cloudinaryOptimized(it.primaryImageUrl, 150)} alt={it.productName} className="h-16 w-16 rounded-lg object-cover" />
                    <div className="flex-1">
                      <p className="font-semibold">{it.productName}</p>
                      <p className="text-xs text-muted-foreground">{[it.size, it.material, it.finish].filter(Boolean).join(" · ")}</p>
                      <p className="text-xs text-muted-foreground">Qty {it.quantity.toLocaleString()} × {fmt(it.unitPrice)}</p>
                    </div>
                    <p className="font-semibold">{fmt(it.lineTotal)}</p>
                  </li>
                )))}
              </ul>
            </div>

            {order.trackingEvents && order.trackingEvents.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-6">
                <h2 className="font-display text-lg">Tracking</h2>
                {order.tumabodaTrackingCode && (
                  <p className="mt-1 text-xs text-muted-foreground">Tracking number: <span className="font-mono">{order.tumabodaTrackingCode}</span></p>
                )}
                <ol className="mt-4 space-y-4">
                  {order.trackingEvents.map((ev, i) => (
                    <li key={i} className="flex gap-3">
                      <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" />
                      <div>
                        <p className="text-sm font-semibold">{ev.label}</p>
                        {ev.description && <p className="text-xs text-muted-foreground">{ev.description}</p>}
                        <p className="text-[11px] text-muted-foreground">{new Date(ev.at).toLocaleString("en-KE")}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          <aside className="space-y-6">
            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-lg">Summary</h2>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{fmt(order.subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Shipping</dt><dd>{order.shippingFee > 0 ? fmt(order.shippingFee) : order.fulfillmentType === "MANUAL_DELIVERY" ? "Paid to courier" : order.fulfillmentType === "PICKUP" ? "Free (pickup)" : "Free"}</dd></div>
                {savings.comboSaving > 0 && <div className="flex justify-between text-accent" data-testid="order-combo-saving"><dt>Combo saving</dt><dd>-{fmt(savings.comboSaving)}</dd></div>}
                {savings.other > 0 && <div className="flex justify-between text-accent" data-testid="order-other-discount"><dt>{savings.otherLabel}</dt><dd>-{fmt(savings.other)}</dd></div>}
                <div className="border-t border-border pt-2 flex justify-between font-semibold"><dt>Total</dt><dd>{fmt(order.total)}</dd></div>
              </dl>
              <div className="mt-4 rounded-lg bg-secondary p-3 text-xs">
                <p className="font-semibold">{order.paymentMethod}</p>
                <p className="text-muted-foreground">{order.paymentStatus}{order.paymentReference ? ` · ${order.paymentReference}` : ""}</p>
                {order.failureReason && <p className="mt-1 text-destructive">{order.failureReason}</p>}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-6">
              <h2 className="font-display text-lg">
                {order.fulfillmentType === "MANUAL_DELIVERY"
                  ? "Delivery — via your sacco / courier"
                  : order.fulfillmentType === "PICKUP"
                    ? "Pickup at our shop"
                    : order.fulfillmentType === "CHUI_LOCKER"
                      ? "Parcel locker"
                      : "Delivery"}
              </h2>
              <div className="mt-3 space-y-2 text-sm">
                <p className="font-semibold">{order.customerName}</p>

                {order.fulfillmentType === "MANUAL_DELIVERY" ? (
                  <>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mt-3">
                      1. Where you'll collect
                    </p>
                    <p className="flex items-start gap-2 text-muted-foreground">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      {[order.city, order.county].filter(Boolean).join(", ") || "—"}
                    </p>
                    {order.shippingAddress && (
                      <p className="text-xs text-muted-foreground pl-5">
                        Nearest courier office: {order.shippingAddress}
                      </p>
                    )}

                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mt-3">
                      2. Sacco / courier we'll use
                    </p>
                    <p className="text-muted-foreground">
                      <Truck className="mr-1 inline h-3.5 w-3.5" />
                      {order.courierServiceName || "To confirm by phone"}
                      {order.courierType ? ` · ${order.courierType.replace(/_/g, " ").toLowerCase()}` : ""}
                    </p>
                    {order.courierStageOrOffice && (
                      <p className="text-xs text-muted-foreground pl-5">
                        Nairobi stage / office: {order.courierStageOrOffice}
                      </p>
                    )}
                    {!(order.shippingFee > 0) && (
                      <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                        Transport cost is paid directly to the sacco on collection — not included in your order total.
                      </p>
                    )}
                  </>
                ) : order.fulfillmentType === "PICKUP" ? (
                  <p className="text-muted-foreground text-xs">
                    We'll call you when your order is ready for pickup at our shop.
                  </p>
                ) : order.fulfillmentType === "CHUI_LOCKER" ? (
                  <p className="flex items-start gap-2 text-muted-foreground">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {order.chuiLockerName}
                  </p>
                ) : (
                  <p className="flex items-start gap-2 text-muted-foreground">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {order.shippingAddress}, {order.city}
                  </p>
                )}

                <p className="flex items-center gap-2 text-muted-foreground pt-2"><Phone className="h-3.5 w-3.5" /> {order.customerPhone}</p>
                <p className="flex items-center gap-2 text-muted-foreground"><Mail className="h-3.5 w-3.5" /> {order.customerEmail}</p>
                {order.notes && (
                  <p className="mt-2 rounded-lg bg-secondary p-2 text-xs"><Package className="mr-1 inline h-3 w-3" /> {order.notes}</p>
                )}
              </div>
            </div>

            <Link to="/products" className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm hover:bg-secondary">
              <ShoppingBag className="h-4 w-4" /> Continue shopping
            </Link>
          </aside>
        </div>
      </section>
    </DashboardPageShell>
  );
}

export default OrderDetailPage;
