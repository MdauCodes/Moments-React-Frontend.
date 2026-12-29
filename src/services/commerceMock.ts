// ----------------------------------------------------------------------------
// Type-only module. Mock data has been removed — all admin commerce data now
// comes from the live backend via commerceApi.ts.
// ----------------------------------------------------------------------------

// Matches backend: com.mdau...order.entity.OrderStatus
export type OrderStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "PAYMENT_VERIFIED"
  | "IN_PRODUCTION"
  | "READY_FOR_DISPATCH"
  | "DISPATCHED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED";

// Matches backend: com.mdau...order.entity.PaymentStatus
export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";

// Matches backend: com.mdau...order.entity.PaymentMethod
export type PaymentGateway = "PAYHERO" | "MPESA" | "BANK_TRANSFER" | "CASH_ON_DELIVERY";

export interface OrderItem {
  productId: string;
  name: string;
  qty: number;
  unitPrice: number;
  imageUrl?: string;
  category?: string;
  size?: string;
  material?: string;
  finish?: string;
  /** Optional colour/style preference the customer typed on the checkout Confirm-items step. */
  variantNote?: string;
  lineTotal?: number;
  /** Combo lines only: which combo on this order the line belongs to, and how staff see that combo. */
  orderComboId?: string | null;
  comboId?: string | null;
  comboName?: string | null;
  comboPictureUrl?: string | null;
  comboImageUrls?: string[] | null;
}

export interface OrderRecord {
  /** Only on the staff order GET: TumaBoda booking tries, null when there were none. */
  tumabodaBooking?: import("./tumaBodaSettlementService").TumaBodaBookingSummary | null;
  id: string;
  reference: string;
  status: OrderStatus;
  /** Per-fulfillment-mode status (see src/lib/orderStatusV2.ts) — null for orders not yet
   *  backfilled; callers fall back to `status`. */
  statusV2?: string | null;
  /** When statusV2 first became a "completed" value — see the backend's Order.completedAt
   *  Javadoc. Null for an order that hasn't finished yet. Use this (not updatedAt, which
   *  unrelated background jobs can also bump) for anything filtering/sorting by completion time. */
  completedAt?: string | null;
  paymentStatus: PaymentStatus;
  paymentGateway: PaymentGateway;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  county?: string;
  postalCode?: string;
  items: OrderItem[];
  subtotal: number;
  shippingFee: number;
  discount?: number;
  total: number;
  currency: "KES";
  createdAt: string;
  updatedAt: string;
  /** Real backend field (OrderDto.tumabodaTrackingCode) — the code TumaBoda's tracking iframe
   *  URL is built from. See TumaBodaTrackingWidget. */
  tumabodaTrackingCode?: string;
  notes?: string;
  staffNotes?: string;
  assignedTo?: string;
  assignedToId?: string;
  contentsVerified?: boolean;
  deliveryConfirmationStatus?: string;
  vatAmount?: number;
  taxableAmount?: number;
  vatRate?: number;
  etrRequested?: boolean;
  /** Only set once etrRequested and an admin has uploaded the ETR at least once — PENDING/SENT/FAILED/EXPIRED. */
  documentBundleStatus?: string | null;
  documentsEmail?: string;
  courierType?: string;
  courierServiceName?: string;
  courierStageOrOffice?: string;
  collectorName?: string;
  /** Shared across every order linked into the same manual-delivery trip (staff handed 2+ orders
   *  to the same rider/courier in one run) — see ManualDeliveryGroupService. Null/undefined for
   *  the vast majority of orders. */
  manualDeliveryGroupId?: string | null;
  promoCode?: string;
  paymentMethod?: string;
  fulfillmentType?: string;
  /** CHUI_LOCKER only. */
  chuiLockerCode?: string | null;
  chuiLockerName?: string | null;
  chuiStatus?: string | null;
  /** Sandbox/test-mode system — true only for orders placed by a designated internal test
   *  account. Never real revenue; shown as a "TEST" badge, filterable in the Orders list. */
  isTestOrder?: boolean;
  liveTestOrder?: boolean;
  /** Manual Delivery fee — agreed by phone after placement, never charged at checkout. */
  deliveryFeeAmount?: number;
  deliveryFeeStatus?: "UNPAID" | "PENDING_STK" | "PAID";
  deliveryFeeMethod?: "SELF_PAID" | "ADMIN_STK" | "MANUAL_RECORD";
  /** TumaBoda-fulfilled delivery visibility. */
  tumabodaStatus?: string;
  /** Null on a paid TUMABODA_DELIVERY order means delivery creation failed at payment time and
   *  never retried — see AdminOrderController's retry-tumaboda-delivery action. */
  tumabodaDeliveryId?: string;
  tumabodaDeliveryNumber?: string;
  tumabodaCost?: number;
  /** Set when staff scan the rider's QR code at pickup (TumaBoda identity verification) — see
   *  PaymentService.scanRiderForOrder. */
  tumabodaRiderVerifiedAt?: string;
  /** Short-lived OTP TumaBoda now returns on delivery creation — staff read this ALOUD to the
   *  rider at pickup so they can key it into TumaBoda's own app, proving they're actually the
   *  rider assigned to this delivery. Never shown to the customer. Null once cleared by a
   *  restart, or if this booking predates TumaBoda adding the OTP requirement. */
  tumabodaPickupOtpCode?: string | null;
  tumabodaPickupOtpExpiresAt?: string | null;
  /** Set once TumaBoda reports the rider actually entered the OTP — distinct from
   *  tumabodaRiderVerifiedAt (this app's own staff QR-scan check). */
  tumabodaPickupOtpVerifiedAt?: string | null;
  /** Non-null immediately after a TumaBoda booking attempt fails — check this right after a
   *  "mark ready"/"dispatch confirm" response and surface it as an immediate error. */
  tumabodaBookingFailureReason?: string | null;
  /** How many straight delivery-creation attempts have failed since the last success — see
   *  TumaBodaDeliveryCreationRetryService on the backend. */
  tumabodaDeliveryAttempts?: number | null;
  /** True once the backend's automatic retry job has given up on this order — only then does it
   *  need a manual "Retry TumaBoda delivery" click; otherwise it retries itself on a backoff. */
  tumabodaAutoRetryExhausted?: boolean | null;
  /** Number the customer manually typed at checkout specifically for TumaBoda to contact them
   *  on — distinct from the order's main `phone` (M-Pesa number), which may legitimately differ. */
  tumabodaContactPhone?: string | null;
  /** Set when the customer self-confirms receipt on the track-order page — see
   *  OrderService.confirmDelivery. Distinct from any courier/staff-driven status. */
  customerConfirmedDeliveredAt?: string;
  /** Admin-only — never exposed to the customer. Staff can read this back to a customer over the
   *  phone (having confirmed their identity some other way) if they've lost their receipt, so the
   *  customer still self-confirms rather than needing a staff override. */
  deliveryVerificationCode?: string | null;
  refundRequestedAt?: string;
  refundRequestReason?: string;
  refundRequestedBy?: string;
  refundResolvedAt?: string;
  statusHistory?: {
    id?: string;
    fromStatus?: string;
    toStatus: string;
    note?: string;
    changedBy?: string;
    changedAt: string;
  }[];
}

export interface PaymentRecord {
  id: string;
  reference: string;
  orderReference: string;
  gateway: PaymentGateway;
  status: PaymentStatus;
  amount: number;
  currency: "KES";
  customerName: string;
  customerPhone?: string;
  gatewayReference?: string;
  failureReason?: string;
  createdAt: string;
}

export interface DashboardStats {
  revenueToday: number;
  revenueYesterday: number;
  revenue7d: number;
  revenue30d: number;
  ordersToday: number;
  ordersPending: number;
  ordersFailed: number;
  paymentSuccessRate24h: number;
  lowStockCount: number;
  newCustomers7d: number;
  averageOrderValue7d: number;
  revenueSeries7d: { date: string; revenue: number; orders: number }[];
  topProducts: { productId: string; name: string; unitsSold: number; revenue: number }[];
  recentOrders: OrderRecord[];
  failedPayments: PaymentRecord[];
  lowStockProducts: { productId: string; name: string; stock: number; threshold: number }[];
}

export interface CustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  segment: "RETAIL" | "WHOLESALE" | "ENTERPRISE";
  /** NEW = zero orders but still within the just-signed-up grace window — see the backend's own
   *  CustomerDto.Status doc comment for why this is separate from DORMANT. */
  status: "VIP" | "ACTIVE" | "AT_RISK" | "DORMANT" | "NEW";
  lifetimeValue: number;
  ordersCount: number;
  lastOrderAt?: string;
  firstOrderAt?: string;
  averageOrderValue?: number;
  defaultAddress?: string;
  createdAt: string;
  accountType?: "INDIVIDUAL_SHOPPER" | "BUSINESS";
  rewardsPoints?: number | null;
  /** Sandbox/test-mode system — a Super-Admin-designated internal account. Any order this
   *  customer places routes to sandbox gateways and is excluded from all reporting. */
  isTestAccount?: boolean;
  /** Count of accounts that signed up using this customer's referral code — strategic data
   *  (who's driving word-of-mouth growth), separate from rewardsPoints (their own balance). */
  referralCount?: number | null;
  /** Of referralCount, how many actually placed a qualifying order — so a customer whose own
   *  orders have gone quiet but whose referrals are converting doesn't just read as flatly
   *  DORMANT in the list view, where there's no room to expand into the full referral history. */
  referralsConverted?: number;
}

export interface ReferredCustomer {
  id: string;
  referralCode: string;
  refereeEmail: string;
  refereeFirstName: string;
  status: "PENDING" | "CONFIRMED" | "EXPIRED";
  qualifyingAmount?: number | null;
  referrerCreditsAwarded?: number | null;
  refereeCreditsAwarded?: number | null;
  createdAt: string;
}
