// ----------------------------------------------------------------------------
// Storefront order store — mock-live hybrid.
//
// Tries the public Spring Boot endpoints first; falls back to a deterministic
// localStorage-backed mock so the entire checkout → processing → success →
// account/orders loop works even with no backend.
//
// Live endpoints:
//   POST   /api/v1/checkout                        -> create order
//   POST   /api/v1/payments/initiate               -> trigger STK push
//   GET    /api/v1/payments/status/{orderId}        -> poll payment status (UUID)
//   GET    /api/v1/orders/track/{reference}         -> public order tracking
//   GET    /api/v1/public/orders/{ref}?contact=     -> guest lookup
//   GET    /api/v1/customer/orders                  -> authed order list
//   GET    /api/v1/customer/orders/{ref}            -> authed order detail
// ----------------------------------------------------------------------------

import { TotalChangedError } from "@/lib/totalChangedError";
import { isLockerRefusal, LockerRefusedError } from "@/lib/lockerClosedError";
import { apiUrl, apiFetch } from "@/config/api";
import { authFetch, getAccessToken } from "@/contexts/AuthContext";
import type { CartItem } from "@/contexts/CartContext";
import { ComboPriceChangedError, parseComboPriceConflict } from "@/lib/combos";
import { getCheckoutAttribution } from "@/lib/marketingAttribution";
import { metaPurchase } from "@/lib/metaEvents";
import { googlePurchase } from "@/lib/googleEvents";
import type { RefundRequest, RefundDesiredAction } from "@/services/refundStore";
import type { IssueItemView, IssuePick, ResolutionReceiptSummary } from "@/lib/issueItems";

// Mirrors the backend's OrderStatus enum exactly (order/entity/OrderStatus.java) — these are
// the only values the API ever actually returns for order.status.
export type CustomerOrderStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "PAYMENT_VERIFIED"
  | "IN_PRODUCTION"
  | "READY_FOR_DISPATCH"
  | "DISPATCHED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED";

export type CustomerPaymentStatus = "PENDING" | "SUCCESS" | "FAILED" | "CANCELLED";

export interface CustomerOrderItem {
  /** Order item id. New store field: absent on an older store, in which case items can't be picked. */
  id?: string;
  /** What the customer paid per pack after discounts. New store field. */
  unitPaid?: number;
  /** How many of this line can still be reported or returned. New store field. */
  claimable?: number;
  productId: string;
  productName: string;
  primaryImageUrl: string;
  size: string;
  material: string;
  finish: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Combo lines only: which combo (on this order) the line belongs to, its name, and this line's share of the combo saving, when the store sends them. */
  orderComboId?: string | null;
  comboId?: string | null;
  comboName?: string | null;
  comboPictureUrl?: string | null;
  comboImageUrls?: string[] | null;
  comboDiscount?: number | null;
  variantLabel?: string;
  sku?: string;
}

export type CheckoutPaymentMethod = "CASH_ON_DELIVERY" | "BANK_TRANSFER" | "MPESA" | "CARD" | "BANK";

export type FulfillmentType = "PICKUP" | "MANUAL_DELIVERY" | "TUMABODA_DELIVERY" | "CHUI_LOCKER";
export type CourierType = "MATATU" | "PARCEL_SERVICE" | "BOLT_SEND" | "RIDER" | "OTHER" | "HAND_DELIVERY";

export interface CustomerOrder {
  id?: string;
  reference: string;
  /**
   * True only when this record came from an email-matched tracking lookup (or this browser's
   * own checkout-time cache). References are sequential/guessable, so a reference-only lookup
   * returns this as false with financials/address/contact name stripped server-side.
   */
  verified?: boolean;
  invoiceNumber?: string | null;
  paidAt?: string | null;
  status: CustomerOrderStatus;
  /** Per-fulfillment-mode status (see src/lib/orderStatusV2.ts) — null for orders not yet
   *  backfilled; callers fall back to `status`. */
  statusV2?: string | null;
  paymentStatus: CustomerPaymentStatus;
  paymentMethod: CheckoutPaymentMethod;
  paymentReference?: string;
  failureReason?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  county?: string;
  notes?: string;
  items: CustomerOrderItem[];
  /** Receipts for settled complaints and return requests. New store field. */
  resolutionReceipts?: ResolutionReceiptSummary[];
  /** Complaints and the return request with their picked items, when the tracking lookup sends them. */
  complaints?: { id: string | number; items?: IssueItemView[] }[];
  refundRequest?: { id?: string; items?: IssueItemView[] } | null;
  subtotal: number;
  shippingFee: number;
  discount?: number;
  /** All combo savings on this order, when the store sends the figure. */
  comboSaving?: number;
  promoCode?: string | null;
  total: number;
  /** VAT-exclusive taxable amount and the VAT charged on it — present on the raw checkout response. */
  taxableAmount?: number;
  /** VAT-inclusive taxable base BEFORE discount is allocated — for showing the gross→discount→net chain on documents. */
  grossTaxableAmount?: number;
  vatAmount?: number;
  /** Only set once etrRequested and an admin has uploaded the ETR at least once — PENDING/SENT/FAILED/EXPIRED. */
  documentBundleStatus?: string | null;
  /** ETR available for download/resend until this date — null until first uploaded, cleared once EXPIRED. */
  etrAvailableUntil?: string | null;
  currency: "KES";
  createdAt: string;
  updatedAt: string;
  receiptNumber?: string;
  trackingEvents?: { at: string; label: string; description?: string }[];
  fulfillmentType?: FulfillmentType;
  courierType?: CourierType;
  courierServiceName?: string;
  courierStageOrOffice?: string;
  collectorName?: string;
  tumabodaStatus?: string | null;
  /** CHUI_LOCKER only. */
  chuiLockerName?: string | null;
  tumabodaTrackingCode?: string | null;
  /** Set once the customer self-confirms receipt via confirmDelivery() below — only present on
   *  the verified (OTP-unlocked) view, like the rest of the financial/PII fields. */
  customerConfirmedDeliveredAt?: string | null;
  /** Whether confirmDelivery() will demand a scanned/typed receipt code — never the code itself,
   *  which only ever exists on the physical receipt. */
  deliveryVerificationRequired?: boolean;
  /** One-time secret for the Cloudinary tax-invoice upload flow — present only when etrRequested was true. */
  taxInvoiceUploadToken?: string | null;
  etrRequested?: boolean;
  documentsEmail?: string;
  // -- Document availability (verified view only) — the actual PDF bytes are fetched through
  // downloadTrackDocument() below, never a raw Cloudinary URL; these flags just say what's
  // available to offer as a download button. --
  receiptAvailable?: boolean;
  taxInvoiceRequested?: boolean;
  taxInvoiceAvailable?: boolean;
  taxInvoiceAvailableUntil?: string | null;
  etrAvailable?: boolean;
  /** Whether this order was placed while the shop was closed (8am–4pm, Africa/Nairobi) — see
   *  the backend's BusinessHoursConfig. Payment still works 24/7; this only affects when staff
   *  actually start on it. */
  placedOutsideBusinessHours?: boolean;
  /** Full sentence written by the server at payment time — null until the order is paid (and
   *  when paid during opening hours). Display only; never compute hours client-side. */
  outsideHoursMessage?: string | null;
}

export interface PlaceOrderInput {
  /** The combos' total the customer was shown (from the server). The server answers 409 if it differs now. */
  comboTotalShown?: number;
  expectedTotal?: number;
  reviewedLines?: Array<{ groupId: string | null; productId: string; quantity: number; packQuantity: number }>;
  /** variantNote is optional and lives only on this submission shape, not on CartItem itself —
   *  it's checkout-step state (see checkout.tsx's itemNotes), never part of the persisted/synced
   *  cart. */
  items: (CartItem & { variantNote?: string })[];
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    county: string;
    postalCode?: string;
    notes?: string;
  };
  shippingFee: number;
  paymentMethod: CheckoutPaymentMethod;
  promoCode?: string;
  /** Individual Shopper rewards points to redeem against this order. */
  redeemPoints?: number;
  /** Pass from the emailed-code check at checkout; lets a logged-out shopper use that email's coupons. */
  couponToken?: string;
  sessionId?: string;
  fulfillmentType?: FulfillmentType;
  courierType?: CourierType;
  courierServiceName?: string;
  courierStageOrOffice?: string;
  /** Full name of whoever will collect the parcel, checked at the destination office —
   *  MANUAL_DELIVERY only, needs at least two words (enforced both here and server-side). */
  collectorName?: string;
  /** TUMABODA_DELIVERY only — real-time quote needs these. Not yet populated by any UI; the
   *  pin-drop/map component that would collect them is its own design pass, not built yet. */
  dropoffLat?: number;
  dropoffLng?: number;
  /** CHUI_LOCKER only: the locker the customer chose. */
  chuiLockerCode?: string;
  /** Building/apartment/landmark detail — sent separately from customer.address so it reaches
   *  TumaBoda as recipient.locationName rather than being merged into recipient.location. */
  landmarkDetail?: string;
  /** TUMABODA_DELIVERY only — a separate, manually-typed number for TumaBoda's rider-contact
   *  SMS, distinct from customer.phone (which is the M-Pesa number). Required server-side for
   *  TumaBoda orders — see CheckoutRequest.tumabodaContactPhone. */
  tumabodaContactPhone?: string;
  /** Client-generated UUID — prevents duplicate orders on network retry. */
  idempotencyKey?: string;
  /** Customer's own KRA PIN, printed on the tax invoice for their own remittance records. */
  taxInvoiceKraPin?: string;
  /** Customer ticked "Send me my ETR & tax documents" — gates receipt/tax-invoice/ETR delivery until an admin uploads the ETR. */
  etrRequested?: boolean;
  /** Where to email the receipt/tax-invoice/ETR bundle — required server-side when etrRequested is true. */
  documentsEmail?: string;
  /** The privacy policy's "Last updated" string shown next to the consent checkbox at the
   *  moment of submission — see ConsentService/ConsentRecord on the backend. */
  consentPolicyVersion?: string;
}

// ── Normalised status the UI cares about ─────────────────────────────────────
/** CLOSED_ORDER_PAID: the store received the money after the order was cancelled or refunded. */
export type PaymentPollStatus = "PROCESSING" | "SUCCESS" | "FAILED" | "UNKNOWN" | "CLOSED_ORDER_PAID";

export interface PaymentPollResult {
  noAttempt?: boolean;
  /** The store cancelled or refunded this order before it was paid: it can no longer be paid or retried. */
  orderClosed?: boolean;
  status: PaymentPollStatus;
  message?: string;
  orderReference?: string;
  receiptNumber?: string;
  failureReason?: string;
}

// ── Backend response shape from GET /api/v1/payments/status/{orderId} ────────
interface BackendPaymentStatusResponse {
  orderId?: string;
  orderReference?: string;
  status?: string; // PROCESSING | SUCCESS | FAILED | NO_PAYMENT
  message?: string;
  amount?: number;
  receiptNumber?: string;
  failureReason?: string;
  paymentMethod?: string;
  orderClosed?: boolean;
}

// ── localStorage helpers ──────────────────────────────────────────────────────
const STORAGE_KEY = "mpk_customer_orders_v1";

function isBrowser() {
  return typeof window !== "undefined";
}

function readAll(): CustomerOrder[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as CustomerOrder[]) : [];
  } catch {
    return [];
  }
}

function writeAll(rows: CustomerOrder[]) {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rows));
  } catch {
    /* ignore */
  }
}

function nowIso() {
  return new Date().toISOString();
}

// ── Fetch helpers ─────────────────────────────────────────────────────────────
async function tryLiveJson<T>(path: string, init?: RequestInit, authed = false): Promise<T | null> {
  try {
    const res = authed ? await authFetch(apiUrl(path), init) : await fetch(apiUrl(path), init);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// ── Order DTO normaliser (tracking endpoint) ──────────────────────────────────
function normalizeTrackingDto(raw: Record<string, any>): CustomerOrder {
  return {
    id: raw.id,
    reference: raw.reference,
    verified: raw.verified ?? false,
    invoiceNumber: raw.invoiceNumber ?? null,
    paidAt: raw.paidAt ?? null,
    status: raw.status,
    statusV2: raw.statusV2 ?? null,
    paymentStatus: raw.paymentStatus ?? "PENDING",
    paymentMethod: raw.paymentMethod ?? "MPESA",
    customerName: raw.contactName ?? raw.customerName ?? "",
    customerEmail: raw.maskedEmail ?? raw.customerEmail ?? "",
    customerPhone: raw.customerPhone ?? "",
    shippingAddress: raw.shippingAddress ?? raw.deliveryAddress ?? "",
    city: raw.city ?? "",
    county: raw.county ?? "",
    items: (raw.items ?? []).map((it: any) => ({
      id: it.id ?? undefined,
      unitPaid: it.unitPaid == null ? undefined : Number(it.unitPaid),
      claimable: it.claimable == null ? undefined : Number(it.claimable),
      productId: it.productId ?? "",
      productName: it.productName ?? "",
      primaryImageUrl: it.primaryImageUrl ?? "",
      size: it.size ?? "",
      material: it.material ?? "",
      finish: it.finish ?? "",
      quantity: it.quantity ?? 0,
      unitPrice: it.unitPrice ?? 0,
      lineTotal: it.lineTotal ?? 0,
      orderComboId: it.orderComboId ?? null,
      comboId: it.comboId ?? null,
      comboName: it.comboName ?? null,
      comboPictureUrl: it.comboPictureUrl ?? null,
      comboImageUrls: Array.isArray(it.comboImageUrls) ? it.comboImageUrls : null,
      comboDiscount: it.comboDiscount == null ? null : Number(it.comboDiscount),
    })),
    comboSaving: raw.comboSaving == null ? undefined : Number(raw.comboSaving),
    resolutionReceipts: Array.isArray(raw.resolutionReceipts) ? raw.resolutionReceipts : undefined,
    complaints: Array.isArray(raw.complaints) ? raw.complaints : undefined,
    refundRequest: raw.refundRequest ?? null,
    promoCode: raw.promoCode ?? null,
    subtotal: raw.subtotal ?? raw.totalAmount ?? 0,
    shippingFee: raw.deliveryFee ?? raw.shippingFee ?? 0,
    total: raw.totalAmount ?? raw.total ?? 0,
    discount: raw.discount ?? undefined,
    taxableAmount: raw.taxableAmount ?? undefined,
    grossTaxableAmount: raw.grossTaxableAmount ?? undefined,
    vatAmount: raw.vatAmount ?? undefined,
    documentBundleStatus: raw.documentBundleStatus ?? undefined,
    etrAvailableUntil: raw.etrAvailableUntil ?? undefined,
    etrRequested: raw.etrRequested ?? undefined,
    documentsEmail: raw.documentsEmail ?? undefined,
    receiptAvailable: raw.receiptAvailable ?? false,
    taxInvoiceRequested: raw.taxInvoiceRequested ?? false,
    taxInvoiceAvailable: raw.taxInvoiceAvailable ?? false,
    taxInvoiceAvailableUntil: raw.taxInvoiceAvailableUntil ?? undefined,
    etrAvailable: raw.etrAvailable ?? false,
    outsideHoursMessage: raw.outsideHoursMessage ?? null,
    currency: "KES",
    createdAt: raw.createdAt ?? new Date().toISOString(),
    updatedAt: raw.updatedAt ?? new Date().toISOString(),
    fulfillmentType: raw.fulfillmentType ?? undefined,
    tumabodaStatus: raw.tumabodaStatus ?? null,
    tumabodaTrackingCode: raw.tumabodaTrackingCode ?? null,
    chuiLockerName: raw.chuiLockerName ?? null,
    customerConfirmedDeliveredAt: raw.customerConfirmedDeliveredAt ?? null,
    deliveryVerificationRequired: raw.deliveryVerificationRequired ?? false,
    trackingEvents: (raw.statusHistory ?? []).map((h: any) => ({
      at: h.changedAt,
      // Backend returns toStatus (not status) — fall back to status for safety
      label: (h.toStatus ?? h.status ?? "").replace(/_/g, " "),
      description: h.note ?? undefined,
    })),
  };
}

/**
 * Maps the backend's normalised status string to the UI's PaymentPollStatus.
 * Backend always returns one of: PROCESSING | SUCCESS | FAILED | NO_PAYMENT
 */
function mapBackendStatus(raw: string): PaymentPollStatus {
  const s = raw.toUpperCase();
  if (s === "SUCCESS") return "SUCCESS";
  if (s === "FAILED") return "FAILED";
  if (s === "PAID_ON_CLOSED_ORDER") return "CLOSED_ORDER_PAID";
  if (s === "PROCESSING" || s === "NO_PAYMENT") return "PROCESSING";
  return "UNKNOWN";
}

// ── Order store ───────────────────────────────────────────────────────────────
export const orderStore = {
  /**
   * Place an order. Strict: throws if the backend cannot be reached or
   * returns a non-2xx response. No mock fallback.
   */
  async placeOrder(input: PlaceOrderInput): Promise<{ order: CustomerOrder; source: "live" }> {
    const body: Record<string, unknown> = {
      contactName: input.customer.name,
      email: input.customer.email,
      phone: input.customer.phone,
      deliveryAddress: input.customer.address,
      city: input.customer.city,
      county: input.customer.county,
      paymentMethod: input.paymentMethod,
      fulfillmentType: input.fulfillmentType ?? "MANUAL_DELIVERY",
      // productId/quantity/tierId matter here, not just cosmetically: this is what backend
      // pricing actually resolves from whenever the server-side cart for this session is empty
      // at checkout time (session/cart desync — the common case, since our cart is client-side/
      // localStorage-only) — without them, checkout fails with "couldn't price your order
      // correctly". unitPrice is sent for backward-compat/debugging only; the backend always
      // re-resolves the real price from productId+tierId against Product/ProductPricingTier and
      // never trusts this field for the actual charge.
      items: input.items.map((it) => ({
        productId: it.productId,
        quantity: it.quantity,
        size: it.size,
        material: it.material,
        finish: it.finish,
        tierId: it.tierId ?? undefined,
        // Same reasoning as CartContext's addItem POST: a cart line with no tierId already means
        // "the customer chose the single unit", by construction of every place a CartItem gets
        // created — the server needs that said explicitly once a product has more than one way to
        // buy (CheckoutService.resolveInlineItem -> CartService.validateTierSelection).
        individual: it.tierId ? undefined : true,
        unitPrice: it.unitPrice,
        // The Confirm-items checkout step's optional colour/style note — see CheckoutRequest.
        // InlineItem.variantNote server-side. Omitted entirely rather than sent as "" so an
        // untouched field never creates a visible-but-empty note in the admin order view.
        variantNote: it.variantNote || undefined,
      })),
      shippingFee: input.shippingFee,
    };
    if (input.consentPolicyVersion) body.consentPolicyVersion = input.consentPolicyVersion;
    if (input.reviewedLines) body.reviewedLines = input.reviewedLines;
    if (input.expectedTotal != null) body.expectedTotal = input.expectedTotal;
    if (input.idempotencyKey) body.idempotencyKey = input.idempotencyKey;
    if (input.courierType) body.courierType = input.courierType;
    if (input.courierServiceName) body.courierServiceName = input.courierServiceName;
    if (input.courierStageOrOffice) body.courierStageOrOffice = input.courierStageOrOffice;
    if (input.collectorName) body.collectorName = input.collectorName;
    if (input.dropoffLat != null) body.dropoffLat = input.dropoffLat;
    if (input.dropoffLng != null) body.dropoffLng = input.dropoffLng;
    if (input.chuiLockerCode) body.chuiLockerCode = input.chuiLockerCode;
    if (input.landmarkDetail) body.landmarkDetail = input.landmarkDetail;
    if (input.tumabodaContactPhone) body.tumabodaContactPhone = input.tumabodaContactPhone;
    if (input.customer.postalCode) body.postalCode = input.customer.postalCode;
    if (input.customer.notes) body.notes = input.customer.notes;
    if (input.promoCode) body.promoCode = input.promoCode;
    if (input.redeemPoints) body.redeemPoints = input.redeemPoints;
    if (input.couponToken) body.couponToken = input.couponToken;
    if (input.comboTotalShown != null) body.comboTotalShown = input.comboTotalShown;
    if (input.sessionId) body.sessionId = input.sessionId;
    // How this visitor arrived (ad, search, ...). Optional server-side; recorded after the order commits.
    body.attribution = getCheckoutAttribution();
    if (input.etrRequested) {
      body.etrRequested = true;
      body.documentsEmail = input.documentsEmail;
      if (input.taxInvoiceKraPin) body.taxInvoiceKraPin = input.taxInvoiceKraPin;
    }

    let res: Response;
    try {
      res = await apiFetch("/api/v1/checkout", {
        method: "POST",
        session: true,
        auth: true,
        json: body,
      });
    } catch {
      throw new Error("Cannot reach the server. Check your connection and try again.");
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}) as { message?: string; error?: string });
      // The combos cost something else now: nothing was charged; the page shows the new figures and asks first.
      const comboConflict = parseComboPriceConflict(res.status, err);
      if (comboConflict) throw new ComboPriceChangedError(comboConflict);
      // The chosen locker (or all lockers) stopped taking parcels between choosing and paying.
      // ApiError is { error: "Conflict", code: "LOCKER_CLOSED", message }: the reason is in `code`.
      const refusal = (err as any).code ?? (err as any).error;
      if (res.status === 409 && isLockerRefusal(refusal)) throw new LockerRefusedError(refusal, (err as any).message);
      const actualTotal = Number((err as any).actualTotal);
      if (res.status === 409 && (err as any).code === "TOTAL_CHANGED" && Number.isFinite(actualTotal) && actualTotal > 0) {
        throw new TotalChangedError((err as any).message ?? "Your total changed.", actualTotal);
      }
      const msg =
        (err as any).message ??
        (err as any).error ??
        (res.status === 422
          ? "Some details are invalid. Please review the form and try again."
          : res.status === 401
            ? "Please sign in to complete checkout."
            : `Checkout failed (${res.status})`);
      throw new Error(msg);
    }

    const raw = (await res.json()) as any;
    const order: CustomerOrder = {
      ...raw,
      customerName: raw.contactName ?? raw.customerName ?? "",
      customerEmail: raw.email ?? raw.customerEmail ?? "",
      customerPhone: raw.phone ?? raw.customerPhone ?? "",
      shippingAddress: raw.deliveryAddress ?? raw.shippingAddress ?? "",
      shippingFee: Number(raw.deliveryFee ?? raw.shippingFee ?? 0),
      total: Number(raw.totalAmount ?? raw.total ?? 0),
      subtotal: Number(raw.subtotal ?? 0),
    };
    const all = readAll();
    if (!all.some((o) => o.reference === order.reference)) {
      writeAll([order, ...all]);
    }
    return { order, source: "live" };
  },

  /**
   * Trigger an STK push.
   * Uses POST /api/v1/payments/initiate with paymentMethod MPESA.
   */
  async startMpesaStk(
    orderId: string,
    phone: string,
    paymentMethod: CheckoutPaymentMethod = "MPESA",
    expectedTotal?: number,
  ): Promise<{ success: boolean; message?: string; errorCode?: string }> {
    let res: Response;
    try {
      res = await apiFetch("/api/v1/payments/initiate", {
        method: "POST",
        session: true,
        auth: true,
        json: expectedTotal != null && Number.isFinite(expectedTotal) ? { orderId, paymentMethod, phone, expectedTotal } : { orderId, paymentMethod, phone },
      });
    } catch {
      return {
        success: false,
        errorCode: "NETWORK_ERROR",
        message: "Cannot reach the payment service. Check your connection and try again.",
      };
    }

    if (res.ok) return { success: true };

    let errorCode = "UNKNOWN";
    let message = `Payment initiation failed (${res.status})`;

    try {
      const err = (await res.json()) as { code?: string; errorCode?: string; error?: string; message?: string };
      errorCode = err.code ?? err.errorCode ?? err.error ?? errorCode;
      message = err.message ?? message;
    } catch {
      /* non-JSON body */
    }

    if (errorCode === "MERCHANT_UNAVAILABLE") {
      message = "Payment is temporarily unavailable. Please try again in a few minutes or contact support.";
    }

    return { success: false, errorCode, message };
  },

  /**
   * Poll payment status.
   * Calls GET /api/v1/payments/status/{orderId} (orderId is the UUID from the order).
   */
  async getPaymentStatus(orderId: string): Promise<PaymentPollResult> {
    try {
      const res = await apiFetch(`/api/v1/payments/status/${encodeURIComponent(orderId)}`, {
        session: true,
        auth: true,
      });

      if (!res.ok) {
        return { status: "UNKNOWN", message: `Status check failed (${res.status})` };
      }

      const data = (await res.json()) as BackendPaymentStatusResponse;
      if (data.status === "NO_PAYMENT") return { status: "PROCESSING", noAttempt: true, orderClosed: data.orderClosed === true };
      const status = mapBackendStatus(data.status ?? "");

      if (status === "SUCCESS" && data.orderReference) {
        const all = readAll();
        const idx = all.findIndex((o) => o.reference === data.orderReference || o.id === orderId);
        if (idx >= 0) {
          all[idx] = {
            ...all[idx],
            paymentStatus: "SUCCESS",
            receiptNumber: data.receiptNumber ?? all[idx].receiptNumber,
            paymentReference: data.receiptNumber ?? all[idx].paymentReference,
            updatedAt: nowIso(),
          };
          writeAll(all);
          // Tell Meta about the sale (browser side). Value excludes delivery — see metaEvents.ts.
          const paid = all[idx];
          metaPurchase({
            reference: paid.reference,
            value: (paid.total ?? 0) - (paid.shippingFee ?? 0),
            lines: (paid.items ?? []).map((i) => ({ productId: i.productId, quantity: i.quantity })),
          });
          // Same moment and value for Google (dataLayer). Enhanced-conversion data is added only with consent.
          googlePurchase({
            reference: paid.reference,
            value: (paid.total ?? 0) - (paid.shippingFee ?? 0),
            lines: (paid.items ?? []).map((i) => ({
              productId: i.productId,
              name: i.productName,
              price: i.quantity > 0 ? i.lineTotal / i.quantity : i.unitPrice,
              quantity: i.quantity,
            })),
            email: paid.customerEmail,
            phone: paid.customerPhone,
          });
        }
      }

      return {
        status,
        message: data.message,
        orderReference: data.orderReference,
        receiptNumber: data.receiptNumber,
        failureReason: data.failureReason,
        orderClosed: data.orderClosed === true,
      };
    } catch {
      return { status: "UNKNOWN", message: "Network error checking payment status." };
    }
  },

  /**
   * Public order tracking by reference — no auth required.
   * @param email When supplied and it matches the order's own email, the backend returns the
   *              full record (financials, contact name, delivery address) instead of the
   *              redacted status-only view — see OrderTrackingDto.verified.
   */
  async getStatus(reference: string, email?: string, accessToken?: string): Promise<{ order: CustomerOrder | null; source: "live" | "mock" }> {
    // email/accessToken travel as headers, not query params — accessToken unlocks full order
    // PII, and a query string would otherwise land in access logs, browser history, and Referer
    // headers.
    const headers: Record<string, string> = {};
    if (email?.trim()) headers["X-Order-Email"] = email.trim();
    if (accessToken) headers["X-Order-Access-Token"] = accessToken;
    const live = await tryLiveJson<Record<string, any>>(
      `/api/v1/orders/track/${encodeURIComponent(reference)}`,
      Object.keys(headers).length ? { headers } : undefined,
    );
    if (live) {
      const order = normalizeTrackingDto(live);
      const all = readAll();
      const idx = all.findIndex((o) => o.reference === order.reference);
      if (idx >= 0) {
        const existing = all[idx];
        // A verified fetch (OTP-confirmed, or this browser's own checkout-time record) is a
        // strict superset of the redacted unverified view — take it wholesale rather than
        // cherry-picking fields. A narrower merge here previously caused new fields (fulfillmentType,
        // tumabodaTrackingCode) to silently never propagate into an already-cached record.
        //
        // The unverified branch MUST NOT carry forward previously-cached PII/financial fields
        // (customerEmail, customerPhone, shippingAddress, items, total, etc.) — this is a shared
        // localStorage cache, not a per-person one. If this browser ever legitimately saw an
        // order's full detail (this device's own checkout, or a real past OTP verify), a *later,
        // different* person using the same browser could otherwise pull that same full detail
        // back out via a bare reference-only lookup — no email, no OTP — completely defeating the
        // OTP gate on shared/public/family devices. The fresh, correctly-redacted fields from this
        // response (masked email, empty items, zero total, etc.) must always win; only tracking
        // history (never sensitive) falls back to the cache if this response happened to omit it.
        all[idx] = order.verified
          ? { ...existing, ...order }
          : {
              ...existing,
              ...order,
              trackingEvents: order.trackingEvents?.length ? order.trackingEvents : existing.trackingEvents,
            };
      } else {
        all.unshift(order);
      }
      writeAll(all);
      return { order: idx >= 0 ? all[idx] : order, source: "live" };
    }
    const found = readAll().find((o) => o.reference === reference) ?? null;
    return { order: found, source: "mock" };
  },

  /**
   * Downloads one of an order's documents (receipt / tax-invoice / etr) through the backend's
   * OTP-re-checked proxy — never a raw Cloudinary URL, so a forwarded/leaked link can't work
   * forever the way a direct link in an email used to. See CustomerOrder's
   * receiptAvailable/taxInvoiceAvailable/etrAvailable flags for what to offer.
   */
  async downloadTrackDocument(
    reference: string, email: string, accessToken: string, type: "receipt" | "tax-invoice" | "etr",
  ): Promise<Blob> {
    const res = await fetch(
      apiUrl(`/api/v1/orders/track/${encodeURIComponent(reference)}/documents/${type}`),
      { headers: { "X-Order-Email": email, "X-Order-Access-Token": accessToken } },
    );
    if (!res.ok) throw new Error("That document isn't available right now.");
    return res.blob();
  },

  /** A resolution receipt PDF, with the same checks as the payment receipt. Guests prove the order
   *  with the email and access token; signed-in customers use their own session. */
  async downloadResolutionReceipt(
    reference: string, receiptId: string, guest?: { email: string; accessToken: string },
  ): Promise<Blob> {
    const ref = encodeURIComponent(reference);
    const id = encodeURIComponent(receiptId);
    const res = guest
      ? await fetch(apiUrl(`/api/v1/orders/track/${ref}/documents/resolution-receipt/${id}`), {
          headers: { "X-Order-Email": guest.email, "X-Order-Access-Token": guest.accessToken },
        })
      : await authFetch(apiUrl(`/api/v1/customer/orders/${ref}/documents/resolution-receipt/${id}`));
    if (!res.ok) throw new Error("That receipt isn't available right now.");
    return res.blob();
  },

  /**
   * Guest counterpart to refundStore.submit/getForOrder — for a checkout with no account, proven
   * via the same OTP email+accessToken pair as document downloads above rather than a login
   * session. See PublicOrderController's /track/{reference}/refund-request endpoints.
   */
  async submitTrackRefundRequest(
    reference: string, email: string, accessToken: string,
    input: { reason: string; desiredAction: RefundDesiredAction; items?: IssuePick[] },
  ): Promise<RefundRequest> {
    const res = await fetch(
      apiUrl(`/api/v1/orders/track/${encodeURIComponent(reference)}/refund-request`),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Order-Email": email,
          "X-Order-Access-Token": accessToken,
        },
        body: JSON.stringify(input),
      },
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}) as { message?: string });
      throw new Error((err as any).message ?? "Couldn't submit your request right now.");
    }
    return (await res.json()) as RefundRequest;
  },

  async getTrackRefundRequest(reference: string, email: string, accessToken: string): Promise<RefundRequest | null> {
    const res = await fetch(
      apiUrl(`/api/v1/orders/track/${encodeURIComponent(reference)}/refund-request`),
      { headers: { "X-Order-Email": email, "X-Order-Access-Token": accessToken } },
    );
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return (await res.json()) as RefundRequest;
  },

  /**
   * Full order detail for building an invoice/receipt PDF. Prefers this
   * browser's own local record (written by placeOrder/getPaymentStatus at
   * checkout — full pricing, address, phone) over the public tracking
   * endpoint, which is deliberately redacted. Falls back to the tracking
   * endpoint when there's no local record — e.g. a different device.
   */
  async getFullOrder(reference: string): Promise<{ order: CustomerOrder | null; source: "cached" | "live" | "mock" }> {
    const cached = readAll().find((o) => o.reference === reference);
    if (cached) return { order: cached, source: "cached" };
    const { order, source } = await this.getStatus(reference);
    return { order, source };
  },

  /** Guest lookup — reference + email or phone. */
  async lookup(reference: string, contact: string): Promise<{ order: CustomerOrder | null; source: "live" | "mock" }> {
    const live = await tryLiveJson<CustomerOrder>(
      `/api/v1/public/orders/${encodeURIComponent(reference)}?contact=${encodeURIComponent(contact)}`,
    );
    if (live) {
      const o = live as any;
      return {
        order: {
          ...o,
          customerName: o.contactName ?? o.customerName ?? "",
          customerEmail: o.email ?? o.customerEmail ?? "",
          customerPhone: o.phone ?? o.customerPhone ?? "",
          shippingAddress: o.deliveryAddress ?? o.shippingAddress ?? "",
          shippingFee: Number(o.deliveryFee ?? o.shippingFee ?? 0),
          total: Number(o.totalAmount ?? o.total ?? 0),
          subtotal: Number(o.subtotal ?? 0),
        },
        source: "live",
      };
    }
    const c = contact.trim().toLowerCase();
    const found =
      readAll().find(
        (o) =>
          o.reference === reference &&
          (o.customerEmail.toLowerCase() === c || o.customerPhone.replace(/\s+/g, "") === contact.replace(/\s+/g, "")),
      ) ?? null;
    return { order: found, source: "mock" };
  },

  /** Public order tracking by reference (alias for getStatus). */
  async trackByReference(reference: string, email?: string, accessToken?: string): Promise<{ order: CustomerOrder | null; source: "live" | "mock" }> {
    return this.getStatus(reference, email, accessToken);
  },

  /** Step 1 of order-email OTP verification — always resolves, even if the email doesn't match. */
  async sendOrderOtp(reference: string, email: string): Promise<void> {
    try {
      await apiFetch(`/api/v1/orders/track/${encodeURIComponent(reference)}/send-otp`, {
        method: "POST",
        json: { email },
      });
    } catch {
      throw new Error("Cannot reach the server. Check your connection and try again.");
    }
  },

  /** Step 2 — throws with the backend's message on an invalid/expired code. */
  async verifyOrderOtp(reference: string, email: string, otp: string): Promise<{ accessToken: string }> {
    let res: Response;
    try {
      res = await apiFetch(`/api/v1/orders/track/${encodeURIComponent(reference)}/verify-otp`, {
        method: "POST",
        json: { email, otp },
      });
    } catch {
      throw new Error("Cannot reach the server. Check your connection and try again.");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}) as { message?: string });
      throw new Error((err as any).message ?? "Invalid or expired code.");
    }
    return (await res.json()) as { accessToken: string };
  },

  /** Customer self-confirms receipt of a dispatched order — requires the same email+accessToken
   *  pair verifyOrderOtp() returned, plus (for orders that have one) the code printed on the
   *  receipt as proof the parcel is actually in hand, scanned or typed in. Response is the
   *  refreshed, verified tracking record, same shape getStatus() normalizes. */
  async confirmDelivery(reference: string, email: string, accessToken: string, scannedCode?: string): Promise<CustomerOrder> {
    let res: Response;
    try {
      res = await apiFetch(`/api/v1/orders/track/${encodeURIComponent(reference)}/confirm-delivery`, {
        method: "POST",
        json: { email, accessToken, scannedCode },
      });
    } catch {
      throw new Error("Cannot reach the server. Check your connection and try again.");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}) as { message?: string });
      throw new Error((err as any).message ?? "Could not confirm delivery.");
    }
    return normalizeTrackingDto(await res.json());
  },

  /** Public order lookup by email (paginated, masked results). */
  async findByEmail(
    email: string,
    page = 0,
    size = 10,
  ): Promise<{ rows: CustomerOrder[]; total: number; totalPages: number; page: number }> {
    try {
      const res = await apiFetch(
        `/api/v1/orders/by-email?email=${encodeURIComponent(email)}&page=${page}&size=${size}`,
      );
      if (!res.ok) return { rows: [], total: 0, totalPages: 0, page };
      const data: any = await res.json().catch(() => ({}));
      const rawRows: any[] = Array.isArray(data) ? data : (data.content ?? []);
      const rows: CustomerOrder[] = rawRows.map((o: any) => ({
        ...o,
        customerName: o.contactName ?? o.customerName ?? "",
        customerEmail: o.maskedEmail ?? o.email ?? o.customerEmail ?? "",
        customerPhone: o.phone ?? o.customerPhone ?? "",
        shippingAddress: o.deliveryAddress ?? o.shippingAddress ?? "",
        shippingFee: Number(o.deliveryFee ?? o.shippingFee ?? 0),
        total: Number(o.totalAmount ?? o.total ?? 0),
        subtotal: Number(o.subtotal ?? 0),
        items: o.items ?? [],
      }));
      const totalElements = Array.isArray(data) ? rows.length : (data.totalElements ?? rows.length);
      const totalPages = Array.isArray(data) ? 1 : (data.totalPages ?? 1);
      return { rows, total: totalElements, totalPages, page };
    } catch {
      return { rows: [], total: 0, totalPages: 0, page };
    }
  },

  /** Authed: list current customer's orders. */
  async listMine(
    page = 0,
    size = 20,
  ): Promise<{
    rows: CustomerOrder[];
    total: number;
    page: number;
    totalPages: number;
    source: "live" | "mock";
  }> {
    if (getAccessToken()) {
      const live = await tryLiveJson<
        | CustomerOrder[]
        | {
            content: CustomerOrder[];
            totalElements?: number;
            totalPages?: number;
            number?: number;
          }
      >(`/api/v1/customer/orders?page=${page}&size=${size}`, undefined, true);
      if (live) {
        const rawRows = Array.isArray(live) ? live : (live.content ?? []);
        const rows = rawRows.map((o: any) => ({
          ...o,
          customerName: o.contactName ?? o.customerName ?? "",
          customerEmail: o.email ?? o.customerEmail ?? "",
          customerPhone: o.phone ?? o.customerPhone ?? "",
          shippingAddress: o.deliveryAddress ?? o.shippingAddress ?? "",
          shippingFee: Number(o.deliveryFee ?? o.shippingFee ?? 0),
          total: Number(o.totalAmount ?? o.total ?? 0),
          subtotal: Number(o.subtotal ?? 0),
        }));
        const totalElements = Array.isArray(live) ? rows.length : (live.totalElements ?? rows.length);
        const totalPages = Array.isArray(live) ? 1 : (live.totalPages ?? 1);
        const number = Array.isArray(live) ? page : (live.number ?? page);
        return { rows, total: totalElements, page: number, totalPages, source: "live" };
      }
    }
    const all = readAll();
    return { rows: all, total: all.length, page: 0, totalPages: 1, source: "mock" };
  },

  /** Lifetime spend (paid orders only) for the dashboard's own stat tile — matches what the
   *  admin customer view shows about this same customer, since both read the same backend query. */
  async getSummary(): Promise<{ ordersCount: number; lifetimeValue: number } | null> {
    if (!getAccessToken()) return null;
    const live = await tryLiveJson<{ ordersCount: number; lifetimeValue: number }>(
      "/api/v1/customer/orders/summary",
      undefined,
      true,
    );
    return live;
  },

  async getMine(reference: string): Promise<{ order: CustomerOrder | null; source: "live" | "mock" }> {
    if (getAccessToken()) {
      const live = await tryLiveJson<CustomerOrder>(
        `/api/v1/customer/orders/${encodeURIComponent(reference)}`,
        undefined,
        true,
      );
      if (live) {
        const o = live as any;
        return {
          order: {
            ...o,
            customerName: o.contactName ?? o.customerName ?? "",
            customerEmail: o.email ?? o.customerEmail ?? "",
            customerPhone: o.phone ?? o.customerPhone ?? "",
            shippingAddress: o.deliveryAddress ?? o.shippingAddress ?? "",
            shippingFee: Number(o.deliveryFee ?? o.shippingFee ?? 0),
            total: Number(o.totalAmount ?? o.total ?? 0),
            subtotal: Number(o.subtotal ?? 0),
          },
          source: "live",
        };
      }
    }
    const found = readAll().find((o) => o.reference === reference) ?? null;
    return { order: found, source: "mock" };
  },

  /**
   * Cancels an order nothing has been paid for, on the spot. A paid order is cancelled by asking
   * our team instead (refundStore.submitCancellation) — refunds are always sent by hand, so the
   * server refuses to cancel one here and says why; that message is thrown as-is.
   */
  async cancelUnpaid(reference: string): Promise<void> {
    let res: Response;
    try {
      res = await apiFetch(`/api/v1/customer/orders/${encodeURIComponent(reference)}/cancel`, {
        method: "POST",
        auth: true,
        session: true,
      });
    } catch {
      throw new Error("Cannot reach the server. Check your connection and try again.");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}) as { message?: string });
      throw new Error((err as { message?: string }).message ?? `Couldn't cancel this order (${res.status})`);
    }
  },

  /** Reorder: re-add past order items to cart. */
  async reorder(reference: string): Promise<{ ok: boolean; message?: string }> {
    try {
      const res = await apiFetch(`/api/v1/customer/orders/${encodeURIComponent(reference)}/reorder`, {
        method: "POST",
        auth: true,
        session: true,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}) as { message?: string });
        return {
          ok: false,
          message: (err as any).message ?? `Reorder failed (${res.status})`,
        };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : "Network error" };
    }
  },

  /**
   * Initiate an M-Pesa STK payment for an order.
   * Legacy alias kept for backward compatibility.
   */
  async initiatePayment(orderId: string, phone: string, paymentMethod: CheckoutPaymentMethod = "MPESA") {
    try {
      const res = await apiFetch("/api/v1/payments/initiate", {
        method: "POST",
        session: true,
        auth: true,
        json: { orderId, paymentMethod, phone },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}) as { message?: string });
        return {
          ok: false as const,
          message: (err as any).message ?? `Payment initiation failed (${res.status})`,
        };
      }
      const data = await res.json().catch(() => ({}));
      return { ok: true as const, data };
    } catch (err) {
      return {
        ok: false as const,
        message: err instanceof Error ? err.message : "Network error",
      };
    }
  },
};

// ── Shipping helpers ──────────────────────────────────────────────────────────
export const SHIPPING_FLAT_KES = 350; // kept as fallback only
