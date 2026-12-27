import { awayNow, awayWithinADay } from "@/lib/holidayClosure";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { GoogleReviewPrompt } from "@/components/GoogleReviewPrompt";
import { RateAndReviewCard } from "@/components/RateAndReviewCard";

import { useEffect, useState } from "react";
import { CheckCircle2, FileDown } from "lucide-react";
import { z } from "zod";
import { SiteLayout } from "@/components/SiteLayout";
import { orderStore, type CustomerOrder } from "@/services/orderStore";
import { downloadReceiptPdf } from "@/lib/pdf";
import { OutsideHoursNotice } from "@/components/OutsideHoursNotice";
import { cleanOutsideHoursMessage } from "@/lib/outsideHours";
import { useSiteConfig } from "@/contexts/SiteConfigContext";

const searchSchema = z.object({ ref: z.string() });



function fmt(n: number) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(n);
}

const BRAND = "#1a472a";

function OrderConfirmationPage() {
  const [_searchParams] = useSearchParams();
  const ref = _searchParams.get("ref") ?? undefined;
  const { businessKraPin } = useSiteConfig();

  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [closedMessage, setClosedMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    orderStore.getFullOrder(ref ?? "").then((res) => {
      if (!cancelled) setOrder(res.order);
    });
    // The cached copy was saved before payment, so the closed-hours sentence (written by the
    // server at payment time) is only on a fresh fetch.
    if (ref) {
      orderStore
        .getStatus(ref)
        .then((res) => {
          const msg = cleanOutsideHoursMessage(res.order?.outsideHoursMessage);
          if (!cancelled && msg) setClosedMessage(msg);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [ref]);

  // The store leaves out items and amounts until the customer proves the order is theirs. Never print those
  // gaps as KES 0: show the amount checkout just took, if we came from there, and no made-up receipt.
  const amountsHidden = !!order && !(order.total > 0) && order.items.length === 0;
  const paidTotal = Number((useLocation().state as { paidTotal?: number | null } | null)?.paidTotal ?? 0);

  const receipt = order?.paymentReference ?? order?.receiptNumber;
  const comboNames = [...new Map((order?.items ?? []).filter(it => it.comboName)
    .map(it => [it.orderComboId ?? it.comboId ?? it.comboName, it.comboName!])).values()];
  const otherDiscount = Math.max(0, Number(order?.discount ?? 0) - Number(order?.comboSaving ?? 0));

  const fulfillment = order?.fulfillmentType ?? "MANUAL_DELIVERY";
  const isPickup = fulfillment === "PICKUP";
  const isCourier = fulfillment === "MANUAL_DELIVERY";
  const isLocker = fulfillment === "CHUI_LOCKER";

  // Paid while closed: nobody is preparing it yet. The notice below says when we start.
  const closedText = closedMessage ?? cleanOutsideHoursMessage(order?.outsideHoursMessage);
  const paidWhileClosed = !!closedText || awayNow(new Date());
  const noDayPromise = paidWhileClosed || awayWithinADay(new Date());

  const heading = isPickup && !paidWhileClosed
    ? "Thank you — ready for pickup"
    : isCourier
      ? "Thank you — order confirmed"
      : "Thank you — order confirmed";

  const subcopy = isPickup ? (
    <>
      We've received your payment. Order{" "}
      <span className="font-semibold text-foreground">{ref}</span> will be packed and ready
      for collection at our shop. We'll call you when it's ready{noDayPromise ? "." : " — usually within 24 hours."}
    </>
  ) : isCourier ? (
    <>
      We've received payment for your goods. Order{" "}
      <span className="font-semibold text-foreground">{ref}</span>{" "}
      {paidWhileClosed ? "is confirmed." : "is now in production."}{" "}
      <strong className="text-foreground">
        Our team will call you at dispatch to confirm the transport cost.
      </strong>{" "}
      You can choose to pay it then, or collect from our shop.
    </>
  ) : isLocker ? (
    <>
      We've received your payment. Order{" "}
      <span className="font-semibold text-foreground">{ref}</span> will be packed and sent to your parcel locker.
      Chui will send you the code that opens it.
    </>
  ) : (
    <>
      We've received your payment. Your order{" "}
      <span className="font-semibold text-foreground">{ref}</span>{" "}
      {paidWhileClosed ? "is confirmed." : "is now in production."} We'll be in touch
      {noDayPromise ? "" : " within 24 hours"} with proofs and a delivery ETA.
    </>
  );

  return (
    <SiteLayout>
      <section className="mx-auto max-w-2xl px-5 py-16 lg:px-8 lg:py-20">
        <div className="rounded-3xl border border-border bg-card p-6 text-center sm:p-10">
          <div
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
            style={{ backgroundColor: `${BRAND}15` }}
          >
            <CheckCircle2 className="h-9 w-9" style={{ color: BRAND }} />
          </div>
          <h1 className="mt-6 font-display text-3xl sm:text-4xl">{heading}</h1>
          <p className="mt-3 text-muted-foreground">{subcopy}</p>

          <OutsideHoursNotice message={closedText} className="mx-auto mt-6 max-w-sm" />

          {order && (
            <dl className="mx-auto mt-8 max-w-sm space-y-2 rounded-2xl border border-border bg-background p-5 text-left text-sm">
              <Row label="Order reference" value={ref ?? ""} mono />
              {receipt && <Row label="M-Pesa receipt" value={receipt} mono />}
              {!amountsHidden && <Row label="Goods after savings" value={fmt(order.total - (order.shippingFee ?? 0))} />}
              {order.shippingFee > 0 && <Row label="Delivery paid" value={fmt(order.shippingFee)} />}
              {(!amountsHidden || paidTotal > 0) && <Row label="Total paid" value={fmt(amountsHidden ? paidTotal : order.total)} />}
              {otherDiscount > 0 && <Row label={order.promoCode ? "Promo saving" : "Reward saving"} value={fmt(otherDiscount)} />}
              {comboNames.length > 0 && <Row label={comboNames.length > 1 ? "Combos" : "Combo"} value={comboNames.join(", ")} />}
              {(order.comboSaving ?? 0) > 0 && <Row label="Combo saving" value={`-${fmt(order.comboSaving ?? 0)}`} />}
              {isPickup ? (
                <Row label="Fulfillment" value="Pickup at shop" />
              ) : isCourier ? (
                <>
                  <Row label="Fulfillment" value="Own courier" />
                  <Row label="Transport cost" value="To be confirmed at dispatch" />
                  {order.courierType && (
                    <Row
                      label="Courier"
                      value={`${order.courierType.replace(/_/g, " ")}${
                        order.courierServiceName ? ` — ${order.courierServiceName}` : ""
                      }`}
                    />
                  )}
                  {order.courierStageOrOffice && (
                    <Row label="Stage / office" value={order.courierStageOrOffice} />
                  )}
                </>
              ) : isLocker ? (
                <Row label="Parcel locker" value={order.chuiLockerName ?? order.shippingAddress} />
              ) : (
                <Row label="Delivery to" value={`${order.shippingAddress}, ${order.city}`} />
              )}
            </dl>
          )}

          {order?.etrRequested && (
            <div className="mx-auto mt-4 max-w-sm rounded-2xl border border-border bg-secondary/30 p-4 text-left text-xs text-muted-foreground">
              {order.documentBundleStatus === "SENT" && order.etrAvailableUntil ? (
                <>
                  Your receipt, tax invoice and ETR have been emailed to{" "}
                  <span className="font-medium text-foreground">{order.documentsEmail}</span>. The ETR stays
                  available for re-download/resend until{" "}
                  <span className="font-medium text-foreground">
                    {new Date(order.etrAvailableUntil).toLocaleDateString("en-KE")}
                  </span>{" "}
                  — after that, contact us with your order reference for a fresh copy.
                </>
              ) : order.documentBundleStatus === "EXPIRED" ? (
                <>
                  Your ETR's download window has expired. Contact us with your order reference and we'll
                  resend it.
                </>
              ) : (
                <>
                  We'll email your receipt, tax invoice and ETR to{" "}
                  <span className="font-medium text-foreground">{order.documentsEmail}</span> once our team
                  has uploaded your ETR — usually within a couple of business days.
                </>
              )}
            </div>
          )}

          {ref ? <RateAndReviewCard reference={ref} /> : <GoogleReviewPrompt variant="hero" />}

          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to={ref ? `/orders/track?ref=${ref}` : "/orders/track"}
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white hover:opacity-90"
              style={{ backgroundColor: BRAND }}
            >
              Track your order
            </Link>
            {order && !amountsHidden && (
              <button
                type="button"
                onClick={() => downloadReceiptPdf({
                  reference: order.reference,
                  invoiceNumber: order.invoiceNumber,
                  businessKraPin,
                  createdAt: order.createdAt,
                  paidAt: order.paidAt,
                  customerName: order.customerName,
                  customerEmail: order.customerEmail,
                  customerPhone: order.customerPhone,
                  shippingAddress: order.shippingAddress,
                  city: order.city,
                  county: order.county,
                  currency: order.currency,
                  subtotal: order.subtotal,
                  shippingFee: order.shippingFee,
                  discount: order.discount,
                  taxableAmount: order.taxableAmount,
                  grossTaxableAmount: order.grossTaxableAmount,
                  vatAmount: order.vatAmount,
                  total: order.total,
                  paymentMethod: order.paymentMethod,
                  paymentStatus: order.paymentStatus,
                  paymentReference: order.paymentReference,
                  receiptNumber: order.receiptNumber,
                  fulfillmentType: order.fulfillmentType,
                  comboSaving: order.comboSaving,
                  items: order.items.map((it) => ({
                    productName: it.productName,
                    size: it.size,
                    material: it.material,
                    finish: it.finish,
                    sku: it.sku,
                    quantity: it.quantity,
                    unitPrice: it.unitPrice,
                    lineTotal: it.lineTotal,
                    comboName: it.comboName,
                  })),
                })}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-6 py-3 text-sm font-semibold text-foreground hover:bg-secondary"
              >
                <FileDown className="h-4 w-4" /> Download receipt
              </button>
            )}
            <Link
              to="/products"
              className="inline-flex items-center gap-2 rounded-full border border-border px-6 py-3 text-sm font-semibold text-foreground hover:bg-secondary"
            >
              Continue shopping
            </Link>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`text-foreground ${mono ? "font-mono font-semibold" : ""}`}>{value}</dd>
    </div>
  );
}

export default OrderConfirmationPage;
