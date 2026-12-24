import { forgetGuest, readGuest, rememberCheckout, riderNumber } from "@/lib/guestCheckout";
import { Link, useNavigate } from "react-router-dom";
import { PaymentFailedFeedback } from "@/components/CheckoutFeedbackCards";
import { SoftNote } from "@/components/SoftNote";
import { CheckoutCouponUnlock, type UnlockedCoupons } from "@/components/CheckoutCouponUnlock";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowLeft,
  X,
  Smartphone,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Loader2,
  Store,
  Truck,
  PackageCheck,
  ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/contexts/CartContext";
import { cartPackName, ComboPriceChangedError, pointsBase, readComboTotalSeen, totalDiffers, type ComboPriceConflict } from "@/lib/combos";
import { useAuth, authFetch } from "@/contexts/AuthContext";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { orderStore, type FulfillmentType, type CourierType } from "@/services/orderStore";
import { TotalChangedError } from "@/lib/totalChangedError";
import {
  clearCheckoutDraft, clearPendingCheckout, identityChangeDropsState, pendingCheckoutFor, readCheckoutDraft,
  readPendingCheckout, resumeActionFor, saveCheckoutDraft, savePendingCheckout, settles, viewerOf, type Viewer,
} from "@/lib/checkoutResume";
import { getSessionId } from "@/config/api";
import { businessAccountApi } from "@/services/businessAccountApi";
import { referralStore } from "@/services/referralStore";
import { profileStore } from "@/services/profileStore";
import { cloudinaryOptimized } from "@/lib/cloudinaryImage";
import { apiUrl, apiFetch } from "@/config/api";
import { trackFunnelStep } from "@/services/checkoutFunnelTracker";
import { recordOrderPlaced } from "@/lib/engagementSignals";
import { CountySelect } from "@/components/CountySelect";
import { AddressAutocompleteInput, type ResolvedAddress } from "@/components/AddressAutocompleteInput";
import { isWithinNairobiCbd } from "@/lib/nairobiCbd";
import { ConsentCheckbox } from "@/components/ConsentCheckbox";
import { PRIVACY_POLICY_VERSION } from "@/lib/policyVersion";
import { RewardDeliveryBanners, REWARD_BANNER_SPACER_CLASS } from "@/components/RewardDeliveryBanners";
import { QuickAddProductStrip } from "@/components/QuickAddProductStrip";
import { buildReceiptPdfBlob } from "@/lib/pdf";
import type { CustomerOrder } from "@/services/orderStore";
import { metaInitiateCheckout } from "@/lib/metaEvents";
import { googleBeginCheckout } from "@/lib/googleEvents";
import { getDeliveryPartner } from "@/data/deliveryPartners";
import { OutsideHoursNotice } from "@/components/OutsideHoursNotice";
import { cleanOutsideHoursMessage } from "@/lib/outsideHours";
import { mpesaFailureAdvice } from "@/lib/mpesaFailure";
import { carryRiderPhone, isValidKenyanPhone, normalizePhone } from "@/lib/kenyanPhone";
import { isStoreCreditChanged, STORE_CREDIT_CHANGED, storeCreditLine } from "@/lib/issueItems";
import { focusFirstError } from "@/lib/formFocus";

const tumaBodaPartner = getDeliveryPartner("tumaboda");

/**
 * Generates the tax invoice PDF client-side (same renderer as the self-serve download on the
 * track-orders page) and uploads it straight to Cloudinary while the customer's browser is still
 * here — the backend only ever hands out a short-lived signed upload slot, never sees the file.
 * Fire-and-forget: if anything fails (network drop, tab closed mid-upload), TaxDocumentService's
 * payment-webhook fallback regenerates the PDF server-side instead, so nothing is lost.
 */
async function uploadTaxInvoicePdf(order: CustomerOrder, uploadToken: string, buyerKraPin: string) {
  try {
    const blob = await buildReceiptPdfBlob({
      reference: order.reference,
      invoiceNumber: order.invoiceNumber,
      buyerKraPin: buyerKraPin || undefined,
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
      courierServiceName: order.courierServiceName,
      items: order.items.map((it) => ({
        productName: it.productName,
        size: it.size,
        material: it.material,
        finish: it.finish,
        sku: it.sku,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        lineTotal: it.lineTotal,
      })),
    });

    const sigRes = await fetch(
      apiUrl(`/api/v1/tax-documents/${encodeURIComponent(order.reference)}/upload-signature`),
      { headers: { "X-Upload-Token": uploadToken } },
    );
    if (!sigRes.ok) return;
    const sig = await sigRes.json();

    const form = new FormData();
    form.append("file", blob, `${sig.publicId}.pdf`);
    form.append("api_key", sig.apiKey);
    form.append("timestamp", String(sig.timestamp));
    form.append("signature", sig.signature);
    form.append("folder", sig.folder);
    form.append("public_id", sig.publicId);

    const uploadRes = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/raw/upload`, {
      method: "POST",
      body: form,
    });
    if (!uploadRes.ok) return;
    const uploaded = await uploadRes.json();

    await fetch(apiUrl(`/api/v1/tax-documents/${encodeURIComponent(order.reference)}/complete`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token: uploadToken,
        cloudinaryUrl: uploaded.secure_url,
        cloudinaryPublicId: uploaded.public_id,
      }),
    });
  } catch {
    // Silent — the payment-webhook fallback covers this order regardless.
  }
}





/** One JSON object, note key -> the customer's last-typed preference note (e.g. "Khaki, size 14"
 *  for a product whose real colour/model options aren't yet structured attributes — see the
 *  Confirm step). Read on entering the Confirm step to prefill a returning customer's note for
 *  the same product+size+tier combination; written on every edit, not just on Continue, so a
 *  half-typed note surviving an accidental tab close is a nice side effect, not the point.
 *
 *  Keyed by product+size+tier, NOT bare productId: a cart can hold two lines of the same product
 *  in different sizes (e.g. a Gift Box in both Small and Large — CartContext.addItem creates
 *  genuinely separate lines for these), and a bare-productId key would have one line's input
 *  silently overwrite the other's, with both order lines then receiving whichever note was typed
 *  last. */
const ITEM_VARIANT_NOTES_KEY = "mpk_item_variant_notes_v1";

function noteKeyFor(item: { productId: string; size?: string | null; tierId?: string | null }): string {
  return `${item.productId}|${item.size ?? ""}|${item.tierId ?? ""}`;
}

function loadSavedItemNotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ITEM_VARIANT_NOTES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Everything the guest-checkout localStorage blob can carry — the plain contact/address fields
 *  passively prefill blank inputs (existing behavior), while `fulfillment`/`resolvedAddress` are
 *  only ever applied via the explicit "Use my saved details" one-tap shortcut (never silently, so
 *  a returning guest isn't auto-jumped into a delivery mode without choosing to). `resolvedAddress`
 *  is omitted for PICKUP orders (nothing to resolve) and for anything saved before this shortcut
 *  existed — those older blobs still work for the passive prefill, they just won't offer the
 *  one-tap shortcut until the guest's next checkout after this ships. */
type SavedGuestCheckoutDetails = {
  name?: string;
  email?: string;
  phone?: string;
  tumabodaPhone?: string;
  city?: string;
  county?: string;
  address?: string;
  postalCode?: string;
  collectorName?: string;
  fulfillment?: FulfillmentType;
  resolvedAddress?: ResolvedAddress | null;
};

const BRAND = "#1a472a";
const POLL_MS = 3000;
const MAX_POLLS = 20;
const TIMEOUT_MS = POLL_MS * MAX_POLLS;
const RESEND_AFTER_MS = 30_000;

type Step = "contact" | "confirm" | "delivery";
// closedPaid: M-Pesa took the money but the order had already been cancelled, so it will not be sent.
type PayState = "idle" | "sending" | "waiting" | "success" | "failed" | "timeout" | "closedPaid";

function fmt(n: number) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 0,
  }).format(n);
}

/** At least a first and last name — the collector's name is checked against ID at the
 *  destination office, so a single word isn't enough to be useful for that. */
function hasFullName(n: string) {
  return n.trim().split(/\s+/).filter(Boolean).length >= 2;
}

const inputCls =
  "w-full rounded-lg border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-ring)] focus:border-transparent transition";
const labelCls = "block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5";

/**
 * Scrolls a just-revealed section into view the moment its stage becomes "complete" — used across
 * the delivery step's accordion-style stages (fulfillment choice, address resolution, Manual
 * Delivery's two sections) so the customer lands on what's next instead of having to scroll
 * themselves. Edge-triggered off a ref, not the `complete` boolean directly, so it fires exactly
 * once per completion (not on every re-render while already complete) — and resets when a stage
 * is reopened via its own "Change"/"Edit" control, so completing it again re-scrolls too.
 */
function useScrollIntoViewOnComplete<T extends HTMLElement>(complete: boolean, ref: React.RefObject<T | null>) {
  const wasComplete = useRef(false);
  useEffect(() => {
    if (complete && !wasComplete.current) {
      wasComplete.current = true;
      const timer = setTimeout(() => {
        ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
      return () => clearTimeout(timer);
    }
    if (!complete) wasComplete.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complete]);
}

function CheckoutModal() {
  const { items, combos, comboTotal, promoEligibleSubtotal, pointsEligibleAmount, cartTotal, clearCart, refreshCart, cartSaving, storeCartSynced, storeCartFailed, forgetBrowserCopy } = useCart();
  // Set when the server says the combos cost something else now; the customer must agree before anything is charged.
  const [comboConflict, setComboConflict] = useState<ComboPriceConflict | null>(null);
  const agreedComboTotal = useRef<number | null>(null);
  // The order total the store answered with when the order was placed, and the one the customer agreed to pay when it differed.
  const placedOrderTotal = useRef<number | null>(null);
  const agreedOrderTotal = useRef<number | null>(null);
  const [totalMismatch, setTotalMismatch] = useState<{ shown: number; actual: number } | null>(null);
  // What the cart showed before checkout re-read it below. Sent as comboTotalShown, so a price that changed between
  // the cart and here is refused by the store and the customer is asked to agree (the page already shows the new one).
  const [comboTotalSeenInCart] = useState<number | null>(() => readComboTotalSeen());
  const { user, isAuthenticated, authChecked } = useAuth();
  const navigate = useNavigate();

  // Re-read the cart on arrival so the customer pays today's prices, and send them back to the
  // cart if something in it sold out since they added it (checkout would refuse it anyway).
  const [cartChecked, setCartChecked] = useState(false);
  const sentBackToCart = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void refreshCart().finally(() => {
      if (!cancelled) setCartChecked(true);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!cartChecked || sentBackToCart.current) return;
    if (items.some((it) => it.purchasable === false) || combos.some((g) => !g.available || g.result?.sellable === false)) {
      sentBackToCart.current = true;
      toast.error("Some items in your cart have sold out or run low since you added them. Please check your cart.");
      navigate("/cart");
    }
  }, [cartChecked, items, combos, navigate]);

  const [step, setStep] = useState<Step>("contact");

  // Confirm step — see ITEM_VARIANT_NOTES_KEY's own comment. Lazy-init from localStorage so a
  // returning customer's note for a product they've bought before is already there.
  const [itemNotes, setItemNotes] = useState<Record<string, string>>(() => loadSavedItemNotes());

  function updateItemNote(noteKey: string, note: string) {
    setItemNotes((prev) => {
      const next = { ...prev, [noteKey]: note };
      try {
        localStorage.setItem(ITEM_VARIANT_NOTES_KEY, JSON.stringify(next));
      } catch {
        // localStorage can throw in a private window with storage blocked — the note still
        // works for this session via state, it just won't survive to the next visit.
      }
      return next;
    });
  }

  // Stable idempotency key for this checkout session — prevents duplicate orders on retry
  const idempotencyKey = useRef<string>(
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36),
  );

  // Fulfillment — null until the customer makes the pickup-vs-delivery choice; for "delivery",
  // it then resolves to TUMABODA_DELIVERY or MANUAL_DELIVERY automatically based on coverage
  // (see the effect below), or MANUAL_DELIVERY explicitly if they can't find their address.
  const [fulfillment, setFulfillment] = useState<FulfillmentType | null>(null);
  // Top-level gate: has the customer chosen "have it delivered" at all yet? Distinct from
  // `fulfillment` because "delivery chosen, but not yet resolved to Manual vs TumaBoda" is a
  // real intermediate state (waiting on county + coverage check).
  const [wantsDelivery, setWantsDelivery] = useState<boolean | null>(null);
  const [courierType, setCourierType] = useState<CourierType | "">("");
  const [courierServiceName, setCourierServiceName] = useState("");
  const [courierStageOrOffice, setCourierStageOrOffice] = useState("");
  // Full name of whoever will actually collect the parcel — checked against ID at the
  // destination office, per the client's explicit decision. Deliberately separate from the
  // orderer's own `name`, since they're often not the same person.
  const [collectorName, setCollectorName] = useState("");
  // Set once the courier-suggestion autofill below actually fills something in, purely to show
  // the right copy ("based on past orders" vs. a general starting guess) — null otherwise.
  const [courierSuggestionSource, setCourierSuggestionSource] = useState<string | null>(null);

  // Contact / delivery
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const payerEdited = useRef(false);
  const [savedPayer, setSavedPayer] = useState("");
  const paymentBusy = useRef(false);
  const [reopening, setReopening] = useState(false);
  const paymentEpoch = useRef(0);
  // Separate, manually-typed number specifically for TumaBoda to SMS/call the rider contact —
  // deliberately never pre-filled from `phone` above. The two can legitimately differ (M-Pesa
  // line vs. the number someone actually wants a rider calling), and having the customer type
  // this one themselves, for this stated purpose, is what makes "they consented to sharing this
  // number with TumaBoda" a real, defensible fact rather than an inferred one.
  const [tumabodaPhone, setTumabodaPhone] = useState("");
  // The rider number last copied into the M-Pesa box — see carryRiderPhone.
  const carriedPhoneRef = useRef<string | null>(null);
  // Set when Pay is tapped with a number M-Pesa can't use; cleared as soon as it is edited.
  const [phoneError, setPhoneError] = useState(false);
  const [city, setCity] = useState("");
  const [county, setCounty] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [address, setAddress] = useState("");

  // Precise pin, required once TumaBoda is the resolved fulfillment — feeds dropoffLat/Lng for
  // TumaBoda's real-time quote and delivery creation. Deliberately doesn't try to derive `county`
  // from this: Google's formatted address string doesn't reliably map onto our 47-county list,
  // and a silent mismatch there would quietly break the coverage check. County stays a separate,
  // manual source of truth until the finer coverage-check follow-up (tracked separately) replaces it.
  const [addressText, setAddressText] = useState("");
  const [resolvedAddress, setResolvedAddress] = useState<ResolvedAddress | null>(null);
  // "Can't find your address? Pick your county instead" escape hatch — a real flag, not a
  // sentinel value stuffed into `county`, so it can't collide with a real county string.
  const [showCountyFallback, setShowCountyFallback] = useState(false);
  const [locatingMe, setLocatingMe] = useState(false);
  const [courierInfoExpanded, setCourierInfoExpanded] = useState(false);
  const [manualDeliveryInfoExpanded, setManualDeliveryInfoExpanded] = useState(false);
  // Raw device fix from "Use my current location" — held here for explicit confirmation (GPS can
  // be wrong: indoors, VPN, stale cache) rather than being silently trusted or silently dropped
  // into the search box. Cleared once the customer confirms or rejects it.
  const [gpsFallback, setGpsFallback] = useState<{ description: string; latitude: number; longitude: number; county: string | null } | null>(null);
  // Live delivery-fee preview — debounced call to /api/v1/public/tumaboda/quote whenever the
  // resolved pin changes (see the effect below). Fails closed: an error here drops TumaBoda
  // back to Manual Delivery automatically rather than ever proceeding with a guessed fee.
  const [quotePreview, setQuotePreview] = useState<{
    mode: "UPFRONT" | "POD";
    feeKes: number;
  } | null>(null);
  const [quoteChecking, setQuoteChecking] = useState(false);
  const [quoteUnavailable, setQuoteUnavailable] = useState(false);
  // Shown (dismissibly) when TumaBoda can't take the delivery because its credit is short: the
  // customer keeps their pinned address and simply sees the other options.
  const [tumabodaNote, setTumabodaNote] = useState<string | null>(null);

  // Gates the two sub-views of the "delivery" step: fulfillment/courier details form, then (once
  // confirmed) the payment screen — kept as its own separate step for clarity (found live:
  // merging it into one long scrolling page read as more cluttered, not more compact).
  const [detailsConfirmed, setDetailsConfirmed] = useState(false);
  const [etrRequested, setEtrRequested] = useState(false);
  const [documentsEmail, setDocumentsEmail] = useState("");
  const [taxInvoiceKraPin, setTaxInvoiceKraPin] = useState("");
  const [kraPinPrefilled, setKraPinPrefilled] = useState(false);
  // PayHero was cosmetic — an identical Daraja call under a different label — and has been
  // removed entirely. M-Pesa (Daraja) is the only gateway now.
  const paymentGateway = "MPESA" as const;

  // Promo code
  const [promoCode, setPromoCode] = useState("");
  const [promoChecking, setPromoChecking] = useState(false);
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discount: number; creditLine?: string | null } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  // A guest who proved they own their email (code sent to it) can use that account's coupons/points.
  const [couponPass, setCouponPass] = useState<UnlockedCoupons | null>(null);
  const [autoApplied, setAutoApplied] = useState(false);
  // Business Account welcome code — auto-tried once the cart crosses its
  // minimum, but never overrides a code the customer typed in themselves,
  // and stays fully editable/removable so they can swap in a better one.
  const [welcomeCode, setWelcomeCode] = useState<string | null>(null);
  const welcomeCodeDismissed = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    businessAccountApi
      .getMine()
      .then((acc) => {
        if (acc?.status === "ACTIVE" && acc.welcomeCode) setWelcomeCode(acc.welcomeCode);
        if (acc?.kraPin) {
          setTaxInvoiceKraPin((prev) => prev || acc.kraPin!);
          setKraPinPrefilled(true);
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  // Default the documents-delivery email to whatever the customer already typed in the contact
  // step the moment they tick the ETR box — still fully editable. Works for guests too: `email`
  // is collected in step 1 regardless of auth status, so there's no reason to make a guest
  // retype the same address a second time here.
  useEffect(() => {
    if (etrRequested && !documentsEmail && email.trim()) {
      setDocumentsEmail(email.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etrRequested]);

  // Silently (no toast/error) try the welcome code as soon as it qualifies —
  // the backend's own min-order-amount check is the source of truth for
  // "up to Ksh 5,000 or above", so nothing is hardcoded here. Re-checks on
  // every cart change so it also un-applies itself if the cart drops back
  // below the minimum — but never touches a code the customer typed in.
  useEffect(() => {
    if (!welcomeCode || welcomeCodeDismissed.current || promoEligibleSubtotal <= 0 || appliedRedemption) return;
    if (appliedPromo && !autoApplied) return; // a manually-applied code wins, leave it alone
    if (promoCode.trim() && !appliedPromo) return; // customer is mid-typing their own code
    void tryApplyPromoCode(welcomeCode, { silent: true }).then((ok) => {
      setAutoApplied(ok);
      if (!ok) setAppliedPromo((prev) => (prev?.code === welcomeCode ? null : prev));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [welcomeCode, cartTotal]);

  // The email + pass that unlock someone else's saved coupons, only while the typed email still matches it.
  function passFields(): { email?: string; couponToken?: string } {
    if (isAuthenticated || !couponPass) return {};
    if (email.trim().toLowerCase() !== couponPass.email) return {};
    return { email: couponPass.email, couponToken: couponPass.token };
  }

  // One preview call for both kinds of shopper: logged in, or holding an emailed-code pass.
  async function previewRedeem(points: number, orderTotal: number): Promise<any> {
    const pass = passFields();
    const res = pass.couponToken
      ? await fetch(apiUrl("/api/v1/public/checkout-coupons/redeem-preview"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: pass.email, token: pass.couponToken, points, orderTotal }),
        })
      : await authFetch(apiUrl("/api/v1/customer/referral/redeem/preview"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ points, orderTotal }),
        });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, message: data?.message ?? "We couldn't check that just now.", appliedDiscountKes: 0 };
    return data;
  }

  function resetGuestPass() {
    setCouponPass(null);
    setAppliedPromo(null);
    setAppliedRedemption(null);
    setRedeemInput("");
    setPointsBalance(null);
  }

  useEffect(() => {
    if (!couponPass?.expiresInSeconds) return;
    const timer = window.setTimeout(() => {
      resetGuestPass();
      toast.info("Verify your email again to keep using rewards.");
    }, couponPass.expiresInSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [couponPass]);

  function handleUnlocked(d: UnlockedCoupons) {
    setCouponPass(d);
    setPointsBalance(d.pointsBalance);
    toast.success("Your rewards are unlocked");
  }

  async function tryApplyPromoCode(code: string, opts: { silent?: boolean } = {}): Promise<boolean> {
    if (!code || promoEligibleSubtotal <= 0) return false;
    setPromoChecking(true);
    if (!opts.silent) setPromoError(null);
    try {
      const res = await authFetch(apiUrl("/api/v1/checkout/validate-promo"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // combos count toward the promo's minimum order (owner, 14 Dec 2026); the promo still discounts only the other lines
        body: JSON.stringify({ code, subtotal: promoEligibleSubtotal, orderTotal: promoEligibleSubtotal + (combos.length > 0 ? comboTotal : 0), ...passFields() }),
      });
      const data = await res.json();
      if (data.valid && Number(data.discountAmount) > 0 && promoEligibleSubtotal > 0) {
        setAppliedPromo({ code: data.code ?? code.toUpperCase(), discount: data.discountAmount ?? 0, creditLine: storeCreditLine(data) });
        if (!opts.silent) toast.success("Promo code applied");
        return true;
      }
      if (!opts.silent) {
        setAppliedPromo(null);
        setPromoError(data.message ?? "Invalid promo code");
      }
      return false;
    } catch {
      if (!opts.silent) setPromoError("We couldn't check that code just now. Please try again in a moment.");
      return false;
    } finally {
      setPromoChecking(false);
    }
  }

  async function applyPromoCode() {
    setAutoApplied(false);
    await tryApplyPromoCode(promoCode.trim());
  }

  function removePromoCode() {
    setAppliedPromo(null);
    setPromoCode("");
    setPromoError(null);
    setAutoApplied(false);
    welcomeCodeDismissed.current = true;
  }

  // Individual Shopper rewards points redemption
  const [pointsBalance, setPointsBalance] = useState<number | null>(null);
  const [redeemInput, setRedeemInput] = useState("");
  const [appliedRedemption, setAppliedRedemption] = useState<{ points: number; discount: number } | null>(null);
  const [redeemChecking, setRedeemChecking] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  // Live "≈ KES X" hint while the customer is still typing — reuses the same
  // server-side preview the Apply button commits with, so the number they see
  // before applying and after applying is always consistent (real conversion
  // rate + redemption cap, not a duplicated client-side guess).
  const [previewDiscount, setPreviewDiscount] = useState<number | null>(null);
  const [previewCapped, setPreviewCapped] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    referralStore.getWallet().then((w) => setPointsBalance(w?.balance ?? 0)).catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    const points = parseInt(redeemInput, 10);
    if (!points || points <= 0 || appliedRedemption) {
      setPreviewDiscount(null);
      setPreviewCapped(false);
      return;
    }
    const t = setTimeout(async () => {
      try {
        // Points are taken against the lines outside combos (plus delivery, less the promo), as the store does.
      const preliminaryTotal = pointsBase(pointsEligibleAmount ?? promoEligibleSubtotal ?? cartTotal, shippingFee, appliedPromo?.discount ?? 0);
        const data = await previewRedeem(points, preliminaryTotal);
        if (data.ok === false || !(Number(data.appliedDiscountKes) > 0)) {
          setPreviewDiscount(null);
          return;
        }
        setPreviewDiscount(data.appliedDiscountKes ?? null);
        setPreviewCapped(!!data.capped);
      } catch {
        setPreviewDiscount(null);
      }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redeemInput, appliedRedemption]);

  // A points redemption's discount is computed against the order total at the moment
  // it's applied — if the promo code then changes (applied, removed, or swapped), that
  // discount is stale (computed off a total that no longer applies). Clear it and make
  // the customer re-apply, rather than silently showing a wrong number on screen.
  const prevPromoCodeRef = useRef<string | null>(null);
  // Tracks the last value the city auto-fill effect itself wrote, so the Manual Delivery
  // "Delivering to — Change" button can safely clear a still-unedited guess without ever
  // touching a value the customer typed or edited themselves.
  const lastCityGuessRef = useRef<string>("");
  // Same idea for the courier-suggestion autofill — lets a "Change" that picks a new address/town
  // clear a still-unedited suggestion (so the new town gets its own fresh lookup instead of being
  // silently blocked by leftover values from the previous one) without ever touching a courier
  // field the customer actually typed themselves.
  const lastCourierSuggestionRef = useRef<{ type: CourierType | ""; service: string; stage: string } | null>(null);

  // Scroll targets for the delivery step's accordion stages — see useScrollIntoViewOnComplete.
  const pickupSectionRef = useRef<HTMLDivElement>(null);
  const deliverySearchSectionRef = useRef<HTMLDivElement>(null);
  const coverageResultSectionRef = useRef<HTMLDivElement>(null);
  const manualSection2Ref = useRef<HTMLElement>(null);
  // Lets "Edit" on the collapsed Manual Delivery Section 1 summary reopen the full field set
  // without clearing the destination town that's already there.
  const [manualSection1ForceOpen, setManualSection1ForceOpen] = useState(false);
  // A returning guest's last checkout, full enough to offer the one-tap "Use my saved details"
  // shortcut — set on mount below, cleared once the shortcut is used or the guest starts
  // choosing manually so the banner doesn't linger after it's no longer relevant.
  const [rememberGuest, setRememberGuest] = useState(false);
  const [savedGuestShortcut, setSavedGuestShortcut] = useState<SavedGuestCheckoutDetails | null>(null);
  useEffect(() => {
    const currentCode = appliedPromo?.code ?? null;
    if (prevPromoCodeRef.current !== currentCode && appliedRedemption) {
      setAppliedRedemption(null);
      setRedeemInput("");
      toast.info("Your promo code changed — please re-apply your Reward Coupons redemption.");
    }
    prevPromoCodeRef.current = currentCode;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliedPromo?.code]);

  // The pass belongs to one email: if the shopper changes it, drop what it unlocked.
  useEffect(() => {
    if (!couponPass || isAuthenticated) return;
    if (email.trim().toLowerCase() === couponPass.email) return;
    setCouponPass(null);
    setAppliedPromo(null);
    setAppliedRedemption(null);
    setRedeemInput("");
    setPointsBalance(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  async function applyPointsRedemption(pointsOverride?: number) {
    const points = pointsOverride ?? parseInt(redeemInput, 10);
    if (!points || points <= 0) {
      setRedeemError("Enter how many Reward Coupons to redeem");
      return;
    }
    setRedeemChecking(true);
    setRedeemError(null);
    try {
      // Points are taken against the lines outside combos (plus delivery, less the promo), as the store does.
      const preliminaryTotal = pointsBase(pointsEligibleAmount ?? promoEligibleSubtotal ?? cartTotal, shippingFee, appliedPromo?.discount ?? 0);
      const data = await previewRedeem(points, preliminaryTotal);
      if (data.ok === false) {
        setRedeemError(data.message ?? "Those Reward Coupons can't be used on this order.");
        return;
      }
      if (!(data.appliedDiscountKes > 0) || !(data.pointsUsed > 0)) {
        setRedeemError("No reward coupons can be applied to this order.");
        return;
      }
      setAppliedRedemption({ points: data.pointsUsed, discount: Number(data.appliedDiscountKes) });
      if (data.capped) {
        setRedeemError(data.message || `Rewards can cover up to KES ${data.appliedDiscountKes} of this order, so we used that much.`);
      } else {
        toast.success("Reward Coupons applied");
      }
    } catch {
      setRedeemError("We couldn't check that just now. Please try again in a moment.");
    } finally {
      setRedeemChecking(false);
    }
  }

  function removePointsRedemption() {
    setAppliedRedemption(null);
    setRedeemInput("");
    setRedeemError(null);
  }

  // One-tap redeem-everything — the plain Apply flow still requires typing an exact point count,
  // which is real friction for the common case of "just use what I have." Reuses the same
  // preview/cap/error handling as a manual Apply (via applyPointsRedemption's override param), so
  // there's no separate code path to keep in sync with the server-side redemption rules.
  function useMaxPoints() {
    if (!pointsBalance) return;
    setRedeemInput(String(pointsBalance));
    void applyPointsRedemption(pointsBalance);
  }

  // Destination-driven coverage check — resolves whether real-time-quoted courier delivery is
  // available for the chosen county. Never surfaced to the customer as a named partner, just
  // "Courier Delivery" vs the Manual Delivery fallback. Static-allowlist-backed for now.
  const [covered, setCovered] = useState<boolean | null>(null);
  const [coverageChecking, setCoverageChecking] = useState(false);

  // Nairobi CBD gets its own dual delivery-method choice (Hand Delivery vs TumaBoda) — see the
  // resolved-TumaBoda branch below. Everywhere else, TumaBoda-covered addresses only get the
  // generic "switch to Manual Delivery" escape hatch.
  const isCbd =
    resolvedAddress && resolvedAddress.latitude != null && resolvedAddress.longitude != null
      ? isWithinNairobiCbd(resolvedAddress.latitude, resolvedAddress.longitude)
      : false;
  const { cbdHandDeliveryFeeKes, cbdFreeDeliveryThresholdKes } = useSiteConfig();
  // Matches CheckoutService's own subtotal >= threshold check exactly — shown here so the
  // customer sees "free" up front instead of a fee number that the actual charge then contradicts.
  const qualifiesForFreeCbdDelivery = cartTotal >= cbdFreeDeliveryThresholdKes;
  const cbdHandDeliveryLabel = qualifiesForFreeCbdDelivery
    ? `Free delivery — your order already qualifies (${fmt(cbdFreeDeliveryThresholdKes)}+)`
    : `${fmt(cbdHandDeliveryFeeKes)} delivery fee, or free on orders of ${fmt(cbdFreeDeliveryThresholdKes)} or more`;

  useEffect(() => {
    if (!county.trim()) {
      setCovered(null);
      return;
    }
    let cancelled = false;
    setCoverageChecking(true);
    const t = setTimeout(async () => {
      try {
        const res = await fetch(apiUrl(`/api/v1/public/delivery-coverage?county=${encodeURIComponent(county.trim())}`));
        if (cancelled) return;
        const data = await res.json();
        setCovered(!!data.covered);
      } catch {
        if (!cancelled) setCovered(null);
      } finally {
        if (!cancelled) setCoverageChecking(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [county]);

  // Once "have it delivered" is chosen, resolve fulfillment automatically from the coverage
  // check: first resolution picks TumaBoda (covered) or Manual (not covered); if the customer
  // then changes county away from a covered area, correct back to Manual so they're never left
  // on an option that just disappeared. Doesn't fight a manual override the other way (e.g. the
  // "can't find your address, switch to Courier" escape hatch below) — that's a deliberate choice,
  // not a resolution artifact, so it's left alone unless the county itself changes.
  useEffect(() => {
    if (wantsDelivery !== true) return;
    if (covered === true && fulfillment === null) setFulfillment("TUMABODA_DELIVERY");
    else if (covered === false && fulfillment === null) setFulfillment("MANUAL_DELIVERY");
    else if (covered === false && fulfillment === "TUMABODA_DELIVERY") setFulfillment("MANUAL_DELIVERY");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [covered, wantsDelivery]);

  // Manual Delivery's own "Destination town" field used to always start blank, even when the
  // customer had already searched and picked a real address up above (just one that wasn't
  // TumaBoda-covered) — forcing them to type the same town a second time. Only fills a still-
  // blank field, same "never overwrite what's typed" rule as every other auto-fill in this file.
  // Also covers the "pick your county instead" escape hatch: a customer who lands there is
  // typically genuinely upcountry (their real town didn't resolve via the Nairobi-biased address
  // search at all), so without this they'd pick e.g. "Nyeri" from the county dropdown and then
  // have to type "Nyeri" again right below as the destination town — the same real duplicate-entry
  // problem this effect already exists to prevent for the resolved-address path.
  useEffect(() => {
    if (fulfillment !== "MANUAL_DELIVERY" || city.trim()) return;
    const guess = resolvedAddress ? resolvedAddress.description.split(",")[0]?.trim() : county.trim();
    if (guess) {
      setCity(guess);
      lastCityGuessRef.current = guess;
    }
  }, [fulfillment, resolvedAddress, county, city]);

  // Most Manual Delivery orders are collected by the person who placed them — prefill the
  // collector's name from the contact name already given, but only when it's already a full
  // name (first + last); a single-word contact name isn't enough to satisfy the collector-name
  // requirement anyway, so leaving it blank there prompts the customer to actually type the full
  // name needed for verification rather than silently carrying over something incomplete.
  useEffect(() => {
    if (fulfillment !== "MANUAL_DELIVERY" || collectorName.trim()) return;
    if (hasFullName(name)) setCollectorName(name.trim());
  }, [fulfillment, name, collectorName]);

  // Courier-autofill "learning system" — once a destination town is known, ask the backend what
  // courier real past orders to that town actually used (falls back to a general seeded route
  // guess if no history exists yet). Only fills fields still blank, same rule as every other
  // autofill here; a value the customer already picked/typed is never touched, and this never
  // re-fires just because those fields later get filled (they're deliberately left out of the
  // dependency array below — only `city`/`fulfillment` changing should trigger a fresh lookup).
  useEffect(() => {
    if (fulfillment !== "MANUAL_DELIVERY" || !city.trim()) return;
    if (courierType || courierServiceName.trim() || courierStageOrOffice.trim()) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/v1/public/courier-suggestion?town=${encodeURIComponent(city.trim())}`);
        if (cancelled || res.status === 204 || !res.ok) return;
        const suggestion = await res.json();
        if (cancelled) return;
        setCourierType((prev) => prev || suggestion.courierType || "");
        setCourierServiceName((prev) => prev || suggestion.courierServiceName || "");
        setCourierStageOrOffice((prev) => prev || suggestion.courierStageOrOffice || "");
        setCourierSuggestionSource(suggestion.source ?? null);
        lastCourierSuggestionRef.current = {
          type: suggestion.courierType ?? "",
          service: suggestion.courierServiceName ?? "",
          stage: suggestion.courierStageOrOffice ?? "",
        };
      } catch {
        // Best-effort suggestion — silent failure, customer just fills Section 2 in themselves.
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fulfillment, city]);

  // Accordion-style auto-scroll for the delivery step — see useScrollIntoViewOnComplete's own
  // Javadoc-style comment above. One call per stage; each only fires once per completion.
  useScrollIntoViewOnComplete(fulfillment === "PICKUP", pickupSectionRef);
  useScrollIntoViewOnComplete(wantsDelivery === true, deliverySearchSectionRef);
  useScrollIntoViewOnComplete(Boolean(resolvedAddress) || showCountyFallback, coverageResultSectionRef);
  useScrollIntoViewOnComplete(
    fulfillment === "MANUAL_DELIVERY" && city.trim().length > 0 && hasFullName(collectorName),
    manualSection2Ref,
  );

  // Live delivery-fee preview — fires whenever the resolved pin changes, so the customer sees
  // the real fee before committing rather than only finding out at final checkout. Fails
  // CLOSED on any error: TumaBoda is auto-dropped back to Manual Delivery, never left showing a
  // guessed or stale fee. contactReady is just `name` — the quote request needs no phone number
  // at all (the M-Pesa phone isn't even collected until the later payment screen).
  const contactReady = Boolean(name.trim());
  useEffect(() => {
    // cartTotal drops to 0 the moment a successful order clears the cart (see the payment-success
    // handler below), while this page is still mounted for its 1.2s redirect delay — without this
    // guard, that transient zero total re-fires a quote request TumaBoda correctly rejects
    // (goodsValueKes must be positive), which then flips fulfillment to Manual Delivery and pops
    // an error toast right after the customer just saw a success state.
    if (fulfillment !== "TUMABODA_DELIVERY" || !resolvedAddress || !contactReady || cartTotal <= 0) {
      setQuotePreview(null);
      setQuoteUnavailable(false);
      return;
    }
    let cancelled = false;
    setQuoteChecking(true);
    setQuoteUnavailable(false);
    const t = setTimeout(async () => {
      try {
        // POST body rather than a query string — this carries the customer's name and location,
        // which shouldn't land in access logs, browser history, or Referer headers.
        const res = await fetch(apiUrl(`/api/v1/public/tumaboda/quote`), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lat: resolvedAddress.latitude,
            lng: resolvedAddress.longitude,
            subtotal: cartTotal,
            contactName: name.trim(),
            location: resolvedAddress.description ?? "",
          }),
        });
        if (cancelled) return;
        const data = await res.json();
        if (data.available) {
          setQuotePreview({ mode: data.mode, feeKes: Number(data.customerFacingFeeKes) });
          setQuoteUnavailable(false);
        } else {
          setQuotePreview(null);
          setQuoteUnavailable(true);
          setFulfillment("MANUAL_DELIVERY");
          if (data.reason === "CREDIT") {
            setTumabodaNote(
              data.message ||
                "TumaBoda delivery can't take new orders right now. Manual Delivery and Pickup are both available.",
            );
          } else {
            toast.error(data.message || "TumaBoda delivery isn't available right now — switched to Manual Delivery.");
          }
        }
      } catch {
        if (cancelled) return;
        setQuotePreview(null);
        setQuoteUnavailable(true);
        setFulfillment("MANUAL_DELIVERY");
        toast.error("TumaBoda delivery isn't available right now — switched to Manual Delivery.");
      } finally {
        if (!cancelled) setQuoteChecking(false);
      }
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fulfillment, resolvedAddress, cartTotal, contactReady]);

  // Payment state
  const [payState, setPayState] = useState<PayState>("idle");
  const [orderRef, setOrderRef] = useState<string | null>(null);
  const [outsideHoursMessage, setOutsideHoursMessage] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // M-Pesa's own words for a failure, shown small under the plain-language advice in errorMsg
  // so the customer (and support, if they call) can still see exactly what Safaricom said.
  const [errorRaw, setErrorRaw] = useState<string | null>(null);
  const [showResend, setShowResend] = useState(false);
  const [consent, setConsent] = useState(false);
  // Cancelled (for example by staff) before it was paid: no retry, only "Get my cart back" (reopen).
  const [orderClosed, setOrderClosed] = useState(false);

  // Leaving mid-checkout and coming back (lib/checkoutResume).
  // An order waiting for payment is looked up on the store before anything else shows, so the page never sends the
  // shopper to an empty cart or builds a second order. The half filled form comes back from this tab's own draft.
  const [resuming, setResuming] = useState(() => readPendingCheckout() !== null);
  // State, not a ref: the first save must wait for the render that already shows the restored draft.
  const [draftReady, setDraftReady] = useState(false);
  // Who is looking. Read fresh on every render so late answers can tell the identity changed under them.
  const viewer: Viewer = viewerOf(authChecked ? user : null, getSessionId());
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;
  useEffect(() => {
    if (!authChecked || draftReady) return;
    // Only this owner's draft (or this same guest session's, after signing in). Anyone else's is removed unread.
    const d = readCheckoutDraft(viewer);
    if (d) {
      if (d.name) setName(d.name);
      if (d.email) setEmail(d.email);
      if (d.phone) setPhone(d.phone);
      if (d.payerEdited) payerEdited.current = true;
      if (d.tumabodaPhone) setTumabodaPhone(d.tumabodaPhone);
      if (d.city) setCity(d.city);
      if (d.county) setCounty(d.county);
      if (d.address) setAddress(d.address);
      if (d.postalCode) setPostalCode(d.postalCode);
      if (d.addressText) setAddressText(d.addressText);
      if (d.resolvedAddress) setResolvedAddress(d.resolvedAddress as ResolvedAddress);
      if (d.fulfillment) setFulfillment(d.fulfillment as FulfillmentType);
      if (d.courierType) setCourierType(d.courierType as CourierType);
      if (d.courierServiceName) setCourierServiceName(d.courierServiceName);
      if (d.courierStageOrOffice) setCourierStageOrOffice(d.courierStageOrOffice);
      if (d.collectorName) setCollectorName(d.collectorName);
      if (d.step === "contact" || d.step === "confirm" || d.step === "delivery") setStep(d.step);
      // Same rule as the saved-details shortcut: a delivery choice only counts with its address.
      if (d.detailsConfirmed && (d.fulfillment === "PICKUP" || (d.fulfillment && d.resolvedAddress))) setDetailsConfirmed(true);
    }
    setDraftReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authChecked]);
  // The identity changed while checkout is open (signed out, or another account): drop everything shown. A guest
  // signing in on the same session keeps their own details.
  const shownFor = useRef<Viewer | null>(null);
  useEffect(() => {
    if (!authChecked) return;
    const before = shownFor.current;
    shownFor.current = viewer;
    if (before && identityChangeDropsState(before, viewer)) {
      clearAllTimers();
      paymentEpoch.current++;
      clearCheckoutDraft();
      navigate("/cart", { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authChecked, viewer.owner]);
  useEffect(() => {
    if (!draftReady) return;
    saveCheckoutDraft({
      owner: viewer.owner, step, detailsConfirmed, name, email, phone, payerEdited: payerEdited.current, tumabodaPhone, city, county,
      address, postalCode, addressText, resolvedAddress, fulfillment, courierType, courierServiceName,
      courierStageOrOffice, collectorName,
    });
  }, [draftReady, step, detailsConfirmed, name, email, phone, tumabodaPhone, city, county, address, postalCode, addressText,
      resolvedAddress, fulfillment, courierType, courierServiceName, courierStageOrOffice, collectorName]);

  const timersRef = useRef<{
    poll?: ReturnType<typeof setTimeout>;
    timeout?: ReturnType<typeof setTimeout>;
    resend?: ReturnType<typeof setTimeout>;
  }>({});
  // Event-driven primary channel for payment confirmation, backed up by the poll loop below in
  // case the connection never opens, drops, or the event just doesn't arrive — see enterWaiting.
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (user) {
      setName(`${user.firstName} ${user.lastName}`.trim());
      setEmail(user.email);
    }
  }, [user]);

  // Saved-address reuse — prefill from the account's default address so a returning customer
  // isn't retyping the same details every order. Only fills blank fields, never overwrites
  // something the customer already typed. profileStore's CustomerAddress has no county field
  // today, so county still needs picking manually — a real, known limitation, not an oversight.
  useEffect(() => {
    if (!isAuthenticated) return;
    profileStore
      .get()
      .then(({ profile }) => {
        const defaultAddr = profile.addresses.find((a) => a.isDefault) ?? profile.addresses[0];
        if (!defaultAddr) return;
        setSavedPayer(defaultAddr.phone || "");
        setPhone((prev) => prev || defaultAddr.phone || "");
        setTumabodaPhone((prev) => prev || defaultAddr.phone || "");
        setCity((prev) => prev || defaultAddr.city || "");
        setAddress((prev) => prev || defaultAddr.line1 || "");
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Guest counterpart to the profileStore prefill above — same "only fill blank fields" rule,
  // just sourced from this browser's own last checkout instead of an account. See
  // guestCheckout and the save-on-success effect near payment completion below.
  useEffect(() => {
    if (!authChecked || isAuthenticated) return;
    try {
      const saved = readGuest<SavedGuestCheckoutDetails>();
      if (!saved) return;
      setRememberGuest(true);
      setName((prev) => prev || saved.name || "");
      setEmail((prev) => prev || saved.email || "");
      setSavedPayer(saved.phone || "");
      setPhone((prev) => prev || saved.phone || "");
      setTumabodaPhone((prev) => prev || riderNumber(saved));
      setCity((prev) => prev || saved.city || "");
      setCounty((prev) => prev || saved.county || "");
      setAddress((prev) => prev || saved.address || "");
      setCollectorName((prev) => prev || saved.collectorName || "");
      // Only offer the one-tap shortcut when there's actually a full delivery mode to restore —
      // PICKUP needs nothing further, a delivery mode needs its resolved address too (see the
      // type's own comment on why this can be absent for older saved blobs).
      if (saved.fulfillment === "PICKUP" || (saved.fulfillment && saved.resolvedAddress)) {
        setSavedGuestShortcut(saved);
      }
    } catch {
      // Corrupt/blocked storage — just skip prefill, nothing to recover.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authChecked, isAuthenticated]);

  // Combos live only on the store, so an empty cart is only real once the store has answered.
  const cartEmpty = items.length === 0 && combos.length === 0;
  const waitingForStore = storeCartSynced === false || (!cartEmpty && !cartChecked && !storeCartFailed);
  const loadFailed = !!storeCartFailed;
  useEffect(() => {
    if (cartEmpty && payState === "idle" && !waitingForStore && !loadFailed && !resuming) {
      navigate("/cart", { replace: true });
    }
  }, [cartEmpty, waitingForStore, loadFailed, navigate, payState, resuming]);

  const resumeStarted = useRef(false);
  useEffect(() => {
    if (!authChecked || resumeStarted.current) return;
    resumeStarted.current = true;
    const startedFor = viewer.owner;
    const pending = pendingCheckoutFor(viewer);
    if (!pending) { setResuming(false); return; }
    // Leaving for the confirmation page: stay in the resuming state, or the empty-cart redirect would win the race.
    let leaving = false;
    void (async () => {
      try {
        const res = await orderStore.getPaymentStatus(pending.orderId);
        // Signed out or switched account while asking: this answer is not for whoever is looking now.
        if (viewerRef.current.owner !== startedFor) return;
        const action = resumeActionFor(res);
        if (settles(action)) clearPendingCheckout(pending.orderId);
        if (action === "confirmed") {
          clearCheckoutDraft();
          // Not clearCart(): that empties the store cart, which may hold a newer cart built since (another device).
          // The paid order's lines left the cart when it was placed; just show the store's cart as it is.
          void refreshCart();
          leaving = true;
          navigate(`/order-confirmation?ref=${pending.orderRef}`, { replace: true, state: { paidTotal: pending.total } });
          return;
        }
        // Back on the payment screen for the same order, with the same checkout key and the store's own total.
        setOrderId(pending.orderId);
        setOrderRef(pending.orderRef);
        idempotencyKey.current = pending.checkoutKey;
        placedOrderTotal.current = agreedOrderTotal.current = pending.total;
        setFulfillment((prev) => prev ?? ((pending.fulfillment as FulfillmentType | undefined) ?? null));
        setStep("delivery");
        setDetailsConfirmed(true);
        if (action === "closedPaid") {
          setErrorMsg(res.message ?? "We received your payment, but this order had already been cancelled. Our team will contact you.");
          setPayState("closedPaid");
        } else if (action === "waiting") {
          enterWaiting(pending.orderId, pending.orderRef);
        } else if (action === "retry" || action === "closed") {
          setOrderClosed(action === "closed");
          setErrorMsg(action === "closed"
            ? "This order was cancelled before it was paid, so it can no longer be paid. Choose \"Get my cart back\" to check out again."
            : `Your M-Pesa payment for order ${pending.orderRef} was not completed. You can try again, or cancel it and edit your order.`);
          setPayState("failed");
        } else if (/\(404\)/.test(res.message ?? "")) {
          // The store does not know this order: nothing to come back to.
          clearPendingCheckout(pending.orderId);
          setOrderId(null);
          setOrderRef(null);
          setDetailsConfirmed(false);
        } else {
          // The store did not answer: keep the record and let the shopper check again.
          setPayState("timeout");
        }
      } finally {
        if (!leaving) setResuming(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authChecked]);

  useEffect(() => () => clearAllTimers(), []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { trackFunnelStep("OPENED"); }, []);

  // Meta InitiateCheckout — once, as soon as the cart is known to have items (it can hydrate a
  // render after mount, so this can't be folded into the mount-only effect above).
  const initiatedCheckoutRef = useRef(false);
  useEffect(() => {
    if (initiatedCheckoutRef.current || !cartChecked || (items.length === 0 && combos.length === 0)) return;
    initiatedCheckoutRef.current = true;
    // A cart can hold only combos, so their products count too.
    const lines = [
      ...items.map((i) => ({ productId: i.productId, name: i.productName, total: i.lineTotal, quantity: i.totalUnits ?? i.quantity })),
      ...combos.flatMap((c) =>
        c.lines.map((l) => ({
          productId: l.productId, name: l.productName, total: l.lineTotal, quantity: l.quantity * (l.packQuantity || 1),
        })),
      ),
    ];
    metaInitiateCheckout(lines.map(({ productId, quantity }) => ({ productId, quantity })), cartTotal);
    googleBeginCheckout(
      lines.map((l) => ({ productId: l.productId, name: l.name, price: l.quantity > 0 ? l.total / l.quantity : 0, quantity: l.quantity })),
      cartTotal,
    );
  }, [items, combos, cartTotal, cartChecked]);

  useEffect(() => () => { paymentEpoch.current++; }, []);

  function clearAllTimers() {
    const t = timersRef.current;
    if (t.poll) clearTimeout(t.poll);
    if (t.timeout) clearTimeout(t.timeout);
    if (t.resend) clearTimeout(t.resend);
    timersRef.current = {};
    eventSourceRef.current?.close();
    eventSourceRef.current = null;
  }

  function close() {
    paymentEpoch.current++;
    clearAllTimers();
    navigate("/cart");
  }

  function validateContactInfo(): boolean {
    if (!name.trim() || !email.trim()) {
      toast.error("Please fill all required fields");
      return false;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      toast.error("Enter a valid email");
      return false;
    }
    return true;
  }

  function handleContactSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validateContactInfo()) return;
    trackFunnelStep("CONTACT_COMPLETED", { email: email.trim(), phone: normalizePhone(phone) });
    setStep("confirm");
  }

  function validateDeliveryDetails(): boolean {
    if (!fulfillment) {
      toast.error("Please choose pickup or delivery");
      return false;
    }
    if (fulfillment !== "PICKUP" && !county.trim()) {
      toast.error("Please select where you'd like your order delivered");
      return false;
    }
    // TumaBoda needs real coordinates to book a rider — a county alone isn't enough. Without this
    // gate, an order could be placed and paid as "Fulfilled by TumaBoda" with no way for the
    // backend to actually create the delivery (createTumaBodaDelivery silently skips when
    // deliveryLat/Lng are null), leaving a paid order with no rider ever dispatched.
    if (fulfillment === "TUMABODA_DELIVERY" && !resolvedAddress) {
      toast.error("Please pin your exact delivery address so we can book your TumaBoda rider");
      return false;
    }
    // Fail closed here too, not just in the effect: never let the customer proceed to payment
    // on a still-loading, failed, or stale-from-a-previous-address quote.
    if (fulfillment === "TUMABODA_DELIVERY" && (quoteChecking || !quotePreview)) {
      toast.error("Please wait for the delivery fee to finish calculating.");
      return false;
    }
    if (fulfillment === "MANUAL_DELIVERY") {
      if (!city.trim()) {
        toast.error("Please fill in the destination town");
        return false;
      }
      if (!hasFullName(collectorName)) {
        toast.error("Please enter the full name (first and last) of whoever will collect the parcel");
        return false;
      }
      if (!courierType) {
        toast.error("Please select a courier type (sacco, parcel service, rider, etc.)");
        return false;
      }
      if (!courierServiceName.trim()) {
        toast.error(
          "Please specify the sacco / courier service name (e.g. 2NK, Easy Coach, Tahmeed). If unsure, type 'Not sure — call me'.",
        );
        return false;
      }
    }
    if (etrRequested && !/^\S+@\S+\.\S+$/.test(documentsEmail.trim())) {
      toast.error("Enter a valid email to receive your receipt, tax invoice and ETR");
      return false;
    }
    if (fulfillment === "TUMABODA_DELIVERY" && !isValidKenyanPhone(tumabodaPhone)) {
      toast.error("Please enter the phone number TumaBoda's rider should contact for this delivery");
      return false;
    }
    return true;
  }

  function handleDeliveryDetailsSubmit(e: FormEvent) {
    e.preventDefault();
    if (!validateDeliveryDetails()) return;
    if (!consent) {
      toast.error("Please tick the consent box to continue");
      return;
    }
    // Most customers pay from the number they just gave for the rider, so it goes into the M-Pesa
    // box for them. Done here, once the number is complete: copying while it was being typed left
    // the M-Pesa box holding only its first digit, and Pay could never be used.
    if (fulfillment === "TUMABODA_DELIVERY") {
      const next = payerEdited.current && isValidKenyanPhone(phone)
        ? phone : carryRiderPhone("", tumabodaPhone, carriedPhoneRef.current);
      setPhone(next);
      // Also when both boxes were already filled with the same saved number, so that correcting
      // the rider number later still updates this one.
      if (normalizePhone(next) === normalizePhone(tumabodaPhone)) carriedPhoneRef.current = next;
    }
    setPhoneError(false);
    trackFunnelStep("DELIVERY_CONFIRMED", { fulfillmentType: fulfillment ?? undefined });
    setDetailsConfirmed(true);
  }

  // Clears an untouched courier suggestion so a new address/town gets its own fresh lookup
  // instead of being silently blocked by leftover values from the previous one — same reasoning
  // as the city-guess clearing already done on these same "Change" buttons.
  function clearUntouchedCourierSuggestion() {
    const s = lastCourierSuggestionRef.current;
    if (!s) return;
    if (courierType === s.type && courierServiceName.trim() === s.service && courierStageOrOffice.trim() === s.stage) {
      setCourierType("");
      setCourierServiceName("");
      setCourierStageOrOffice("");
      setCourierSuggestionSource(null);
      lastCourierSuggestionRef.current = null;
    }
  }

  // One-tap "Use my saved details" — restores a returning guest's last checkout in a single
  // action instead of them re-picking Pickup/Delivery and re-searching an address they've already
  // given us before. Deliberately does NOT force the old fulfillment mode back for a delivery
  // order: only the resolved address/county are restored, and the existing coverage-check +
  // auto-resolve effects pick TumaBoda vs Manual fresh from that — coverage can genuinely change
  // between visits, so re-deciding it is more correct than trusting a stale prior choice.
  function applySavedGuestDetails() {
    const saved = savedGuestShortcut;
    if (!saved) return;
    setName((prev) => prev || saved.name || "");
    setEmail((prev) => prev || saved.email || "");
    setPhone((prev) => prev || saved.phone || "");
    setTumabodaPhone((prev) => prev || riderNumber(saved));
    if (saved.postalCode) setPostalCode((prev) => prev || saved.postalCode || "");
    if (saved.fulfillment === "PICKUP") {
      setWantsDelivery(false);
      setFulfillment("PICKUP");
    } else if (saved.resolvedAddress) {
      setWantsDelivery(true);
      setResolvedAddress(saved.resolvedAddress);
      setAddressText(saved.resolvedAddress.description);
      if (saved.county) setCounty(saved.county);
      if (saved.city) setCity((prev) => prev || saved.city || "");
      if (saved.address) setAddress((prev) => prev || saved.address || "");
      if (saved.collectorName) setCollectorName((prev) => prev || saved.collectorName || "");
    }
    setSavedGuestShortcut(null);
  }

  async function useMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      toast.error("Your browser doesn't support location detection — please search your address instead.");
      return;
    }
    setLocatingMe(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        let description = "Current location (approximate)";
        let county: string | null = null;
        try {
          const res = await apiFetch(
            `/api/v1/public/tumaboda/maps/reverse-geocode?lat=${latitude}&lng=${longitude}`,
          );
          if (res.ok) {
            const details = await res.json();
            if (details?.formattedAddress) description = details.formattedAddress;
            // The backend already best-effort-matches a county for this pin (nearest seeded
            // area) — carry it through so a GPS-resolved address doesn't need it re-asked,
            // same as a searched address already does via fetchPlaceDetails.
            if (details?.county) county = details.county;
          }
        } catch {
          // Reverse-geocode failed — still proceed with the raw coordinates below.
        }
        // Never lock the raw device fix straight in as the delivery point — GPS can be wrong
        // (indoors, VPN, stale cache). Surface it for the customer to explicitly confirm or reject
        // first; only a "yes" commits it as resolvedAddress.
        setGpsFallback({ description, latitude, longitude, county });
        setLocatingMe(false);
      },
      () => {
        setLocatingMe(false);
        toast.error("Couldn't access your location — please search for your address instead, or select your county below.");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function startPayment() {
    // fulfillment is only null before the customer reaches this point — handleDeliveryDetailsSubmit
    // already validated it's set before detailsConfirmed (and thus the Pay button) is reachable.
    if (!fulfillment || paymentBusy.current || reopening || (!orderId && !readyToPay)) return;
    if (!isValidKenyanPhone(phone)) { setPhoneError(true); return; }
    paymentBusy.current = true;
    setErrorMsg(null);
    setErrorRaw(null);
    setPayState("sending");
    const phoneNormalized = normalizePhone(phone);

    const deliveryLocationText =
      fulfillment === "TUMABODA_DELIVERY" ? resolvedAddress?.description ?? "" : address.trim();

    try {
      let id = orderId;
      let ref = orderRef;

      if (!id) {
        // Another order of this shopper may still be waiting (another tab, say): ask the store before a second one.
        const other = pendingCheckoutFor(viewerRef.current);
        if (other) {
          const action = resumeActionFor(await orderStore.getPaymentStatus(other.orderId));
          // Paid, or cancelled before payment: either way it no longer holds anything, so its entry goes.
          if (settles(action) || action === "closed") clearPendingCheckout(other.orderId);
          else {
            toast.error(`Order ${other.orderRef} is still waiting for payment. Pay for it, or cancel it, before placing another.`);
            setPayState("idle");
            window.location.assign("/checkout");
            return;
          }
        }
        const { order } = await orderStore.placeOrder({
          // Merges each line's Confirm-items-step note in by the same product+size+tier key
          // used to render it (see noteKeyFor) — a bare productId key would collide when the
          // cart holds two lines of the same product in different sizes. itemNotes is
          // checkout-local state (see its own declaration), never part of the cart itself.
          // After "Pay the new total" the customer agreed to the store's figure, so that is the one expected.
          expectedTotal: agreedOrderTotal.current ?? total,
          reviewedLines,
          comboTotalShown: combos.length > 0 ? agreedComboTotal.current ?? comboTotalSeenInCart ?? comboTotal : undefined,
          items: items.map((it) => ({ ...it, variantNote: itemNotes[noteKeyFor(it)] || undefined })),
          customer: {
            name: name.trim(),
            email: email.trim(),
            phone: phoneNormalized,
            // Pickup has no delivery address to speak of, but the customer may have optionally
            // shared their own area/county (supply-chain/procurement insight only — never used
            // for fulfillment, since they still collect in person regardless).
            address: fulfillment === "PICKUP" ? "" : deliveryLocationText,
            city: city.trim(),
            county: county.trim(),
            postalCode: postalCode.trim() || undefined,
          },
          shippingFee,
          paymentMethod: paymentGateway,
          fulfillmentType: fulfillment,
          idempotencyKey: idempotencyKey.current,
          consentPolicyVersion: PRIVACY_POLICY_VERSION,
          promoCode: appliedPromo?.code,
          redeemPoints: appliedRedemption?.points,
          couponToken: passFields().couponToken,
          etrRequested,
          documentsEmail: etrRequested ? documentsEmail.trim() : undefined,
          taxInvoiceKraPin: taxInvoiceKraPin.trim() || undefined,
          dropoffLat: fulfillment !== "PICKUP" ? resolvedAddress?.latitude ?? undefined : undefined,
          dropoffLng: fulfillment !== "PICKUP" ? resolvedAddress?.longitude ?? undefined : undefined,
          tumabodaContactPhone:
            fulfillment === "TUMABODA_DELIVERY" ? normalizePhone(tumabodaPhone) : undefined,
          ...(fulfillment === "MANUAL_DELIVERY" && courierType
            ? {
                courierType: courierType as CourierType,
                courierServiceName: courierServiceName.trim() || undefined,
                courierStageOrOffice: courierStageOrOffice.trim() || undefined,
                collectorName: collectorName.trim() || undefined,
              }
            : {}),
        });
        id = order.id ?? order.reference;
        ref = order.reference;
        placedOrderTotal.current = Number.isFinite(Number(order.total)) && Number(order.total) > 0 ? Number(order.total) : null;
        setOrderId(id);
        setOrderRef(ref);
        if (id && ref) {
          // The store now holds these lines with the order: the browser copy must never be replayed into a new cart.
          forgetBrowserCopy?.();
          savePendingCheckout({
            orderId: id, orderRef: ref, checkoutKey: idempotencyKey.current,
            total: placedOrderTotal.current ?? total, fulfillment: fulfillment ?? undefined, owner: viewer.owner,
          });
        }
        trackFunnelStep("ORDER_PLACED", { orderReference: ref });
        // Local, client-side only — no new backend call and no new field on the beacon above.
        // Unlocks the post-order engagement moment (see lib/engagementSignals.ts): a customer who
        // has just ordered has earned the right to be asked about an account or the insider list,
        // in a way a stranger who arrived ten seconds ago has not. Recorded here rather than on
        // the confirmation page so it still holds if the customer navigates away mid-payment.
        recordOrderPlaced();
        if (etrRequested) {
          toast.success(`Your receipt, tax invoice and ETR will be emailed to ${documentsEmail.trim()} once we've uploaded your ETR.`);
          if (order.taxInvoiceUploadToken) {
            void uploadTaxInvoicePdf(order, order.taxInvoiceUploadToken, taxInvoiceKraPin.trim());
          }
        }
      }

      if (!id) {
        setPayState("failed");
        setErrorMsg("Could not create order — please try again.");
        return;
      }
      // Never send the prompt for an amount other than the one on screen: if the store's order total differs, stop and ask.
      const actual = placedOrderTotal.current;
      if (actual != null && totalDiffers(total, actual) && agreedOrderTotal.current !== actual) {
        setTotalMismatch({ shown: total, actual });
        setPayState("idle");
        return;
      }
      // Every retry of an existing order asks the store first, including "Pay the new total": never a second prompt
      // while the first may still be paid.
      if (orderId && orderRef) {
        const latest = await orderStore.getPaymentStatus(orderId);
        if (latest.orderClosed && (latest.status === "FAILED" || latest.noAttempt)) {
          setOrderClosed(true);
          setErrorMsg("This order was cancelled before it was paid, so it can no longer be paid. Choose \"Get my cart back\" to check out again.");
          setPayState("failed");
          return;
        }
        if (latest.status !== "FAILED" && !latest.noAttempt) {
          enterWaiting(orderId, orderRef);
          return;
        }
      }
      const init = await orderStore.startMpesaStk(id, phoneNormalized, paymentGateway, actual ?? total);

      if (!init.success) {
        // The store refuses when its total is not the one shown ("... total for this order is KES 1,234.00, not ..."): nothing was sent.
        const refused = /total for this order is KES\s*([\d,]+(?:\.\d+)?)/i.exec(init.message ?? "");
        const refusedTotal = refused ? Number(refused[1].replace(/,/g, "")) : NaN;
        if (Number.isFinite(refusedTotal) && refusedTotal > 0) {
          placedOrderTotal.current = refusedTotal;
          setTotalMismatch({ shown: total, actual: refusedTotal });
          setPayState("idle");
          return;
        }
        setPayState("failed");
        const advice = mpesaFailureAdvice(init.message);
        setErrorMsg(advice ?? init.message ?? "Could not send the M-Pesa prompt. Please try again.");
        setErrorRaw(advice ? init.message ?? null : null);
        return;
      }

      enterWaiting(id, ref!);
    } catch (err) {
      if (err instanceof TotalChangedError) {
        // Nothing was created or charged. Show the new total and let the customer choose, as for a changed order total.
        setTotalMismatch({ shown: total, actual: err.actualTotal });
        setPayState("idle");
        return;
      }
      if (err instanceof ComboPriceChangedError) {
        // Nothing was charged and no M-Pesa prompt was sent. Show the new figures and wait for the customer to agree.
        setComboConflict(err.conflict);
        setPayState("idle");
        void refreshCart();
        return;
      }
      setPayState("failed");
      if (err instanceof Error && isStoreCreditChanged(err.message)) {
        // The credit code holds less than when it was applied: say so plainly and re-read what it covers now.
        setErrorMsg(STORE_CREDIT_CHANGED);
        if (appliedPromo?.code) void tryApplyPromoCode(appliedPromo.code, {});
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      paymentBusy.current = false;
    }
  }

  function payNewTotal() {
    if (!totalMismatch) return;
    agreedOrderTotal.current = totalMismatch.actual;
    setTotalMismatch(null);
    void startPayment();
  }

  function agreeToNewComboPrice() {
    if (!comboConflict) return;
    agreedComboTotal.current = comboConflict.comboTotal;
    setComboConflict(null);
    void startPayment();
  }

  async function editCheckout() {
    if (reopening || paymentBusy.current) return;
    setReopening(true);
    try {
      if (orderId) {
        const res = await apiFetch("/api/v1/cart/reopen", {
          method: "POST", auth: true, session: true, json: { orderId, checkoutKey: idempotencyKey.current },
        });
        if (!res.ok) {
          const problem = await res.json().catch(() => null);
          if (orderClosed) {
            // A prompt for it may still be open: wait for its answer instead of starting a fresh cart (paying twice).
            const latest = await orderStore.getPaymentStatus(orderId);
            if (latest.status === "PROCESSING" && !latest.noAttempt) {
              toast.info("Your last M-Pesa prompt for this order is still open. Waiting for its answer.");
              enterWaiting(orderId, orderRef ?? "");
              return;
            }
            // Otherwise it cannot give its cart back (for example another cart is active): stop pointing at it,
            // so the shopper is not stuck on it, and start again from the cart.
            clearPendingCheckout(orderId);
            toast.error(problem?.message || "This order was cancelled. Please add your items again.");
            navigate("/cart", { replace: true });
            return;
          }
          toast.error(problem?.message || "We couldn't reopen this order. Check its payment status before editing.");
          return;
        }
        paymentEpoch.current++;
        clearAllTimers();
        setOrderId(null);
        setOrderRef(null);
        placedOrderTotal.current = agreedOrderTotal.current = agreedComboTotal.current = null;
        idempotencyKey.current = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
        clearPendingCheckout(orderId);
        setOrderClosed(false);
        await refreshCart();
        setAppliedRedemption(null);
        setAppliedPromo(null);
      }
      setTotalMismatch(null);
      setPayState("idle");
      setDetailsConfirmed(false);
    } catch {
      toast.error("Could not confirm the order status. Check your connection and try again.");
    } finally {
      setReopening(false);
    }
  }

  function enterWaiting(id: string, ref: string) {
    const epoch = ++paymentEpoch.current;
    setPayState("waiting");
    setShowResend(false);
    clearAllTimers();

    timersRef.current.resend = setTimeout(() => setShowResend(true), RESEND_AFTER_MS);
    timersRef.current.timeout = setTimeout(() => {
      paymentEpoch.current++;
      clearAllTimers();
      setPayState("timeout");
    }, TIMEOUT_MS);

    // Separated from the timed poll below so an SSE-triggered check (see the EventSource setup
    // at the bottom of this function) can ask "are we done yet?" on demand without also consuming
    // a slot from the poll's own MAX_POLLS attempts budget or juggling its own reschedule.
    let settled = false;
    const checkStatus = async (): Promise<boolean> => {
      if (settled) return true;
      const res = await orderStore.getPaymentStatus(id);
      if (settled || paymentEpoch.current !== epoch) return true;
      if (res.status === "SUCCESS") {
        settled = true;
        clearAllTimers();
        setPayState("success");
        // The closed-hours sentence only exists once paid, so read it now (server-written).
        void orderStore.getStatus(ref).then((r) => setOutsideHoursMessage(cleanOutsideHoursMessage(r.order?.outsideHoursMessage))).catch(() => {});
        clearCart();
        clearPendingCheckout(id);
        clearCheckoutDraft();
        if (!isAuthenticated && rememberGuest) {
          try {
            const toSave: SavedGuestCheckoutDetails = {
              name, email, phone, tumabodaPhone, city, county, address, postalCode, collectorName,
              fulfillment: fulfillment ?? undefined,
            };
            // Only worth restoring for a delivery mode if there's a real resolved address to go
            // with it — without one (e.g. the "pick your county instead" escape hatch), the
            // one-tap shortcut would have nothing to actually skip past.
            if (fulfillment && fulfillment !== "PICKUP" && resolvedAddress) {
              toSave.resolvedAddress = resolvedAddress;
            }
            rememberCheckout(toSave);
          } catch {
            // Storage full/blocked — losing this prefill-for-next-time is harmless, order already succeeded.
          }
        }
        setTimeout(() => {
          navigate(`/order-confirmation?ref=${ref}`, { state: { paidTotal: placedOrderTotal.current } });
        }, 1200);
        return true;
      }
      if (res.status === "CLOSED_ORDER_PAID") {
        // Never a success screen and never a retry: paying again would take the money twice.
        settled = true;
        clearAllTimers();
        setErrorMsg(res.message ?? "We received your payment, but this order had already been cancelled. Our team will contact you.");
        setPayState("closedPaid");
        clearPendingCheckout(id);
        return true;
      }
      if (res.status === "FAILED") {
        settled = true;
        clearAllTimers();
        if (res.orderClosed) {
          setOrderClosed(true);
          setErrorMsg("This order was cancelled before it was paid, so it can no longer be paid. Choose \"Get my cart back\" to check out again.");
          setPayState("failed");
          return true;
        }
        const advice = mpesaFailureAdvice(res.message);
        setErrorMsg(advice ?? res.message ?? "Payment was not completed.");
        setErrorRaw(advice ? res.message ?? null : null);
        setPayState("failed");
        return true;
      }
      return false;
    };

    let attempts = 0;
    const poll = async () => {
      attempts += 1;
      const done = await checkStatus();
      if (done) return;
      if (attempts >= MAX_POLLS) {
        clearAllTimers();
        setPayState("timeout");
        return;
      }
      timersRef.current.poll = setTimeout(poll, POLL_MS);
    };
    timersRef.current.poll = setTimeout(poll, POLL_MS);

    // Event-driven primary channel, backed up by the poll above — same per-reference SSE stream
    // the tracking page uses (PublicOrderController.trackEvents, no accessToken needed: a bare
    // reference only unlocks coarse status, not full order details). Daraja's callback lands,
    // PaymentService.applySuccessfulPayment fires, and this pushes within about a second instead
    // of waiting up to POLL_MS for the next scheduled check. The poll is deliberately left
    // running unchanged, not widened or torn down — if this connection never opens, drops, or the
    // event just doesn't arrive for any reason, the poll still gets there on its own regardless.
    try {
      const es = new EventSource(apiUrl(`/api/v1/orders/track/${encodeURIComponent(ref)}/events`));
      eventSourceRef.current = es;
      es.addEventListener("status", () => { void checkStatus(); });
    } catch {
      // EventSource construction itself failing (very old browser) — the poll above already covers this.
    }
  }

  async function resendPrompt() {
    if (!orderId || !orderRef || paymentBusy.current) return;
    // Use the same status gate and expected order amount as a normal retry.
    setShowResend(false);
    paymentEpoch.current++;
    clearAllTimers();
    await startPayment();
  }

  // UPFRONT TumaBoda: real quote gets added to the charge. POD: rider collects at the door, so
  // Moments never charges it here — deliberately zero regardless of quotePreview, matching the
  // backend's own POD-vs-upfront split (CheckoutService.checkout). Hand Delivery is the one
  // Manual Delivery courier type with a real, known-at-checkout fee (CheckoutService's own CBD
  // geofence fee/free-threshold) — everywhere else under Manual Delivery, the fee really is
  // agreed by phone after placement, so it correctly stays out of this total.
  const isHandDelivery = fulfillment === "MANUAL_DELIVERY" && courierType === "HAND_DELIVERY";
  const shippingFee =
    fulfillment === "TUMABODA_DELIVERY" && quotePreview?.mode === "UPFRONT"
      ? quotePreview.feeKes
      : isHandDelivery && !qualifiesForFreeCbdDelivery
        ? cbdHandDeliveryFeeKes
        : 0;
  const reviewedLines = [
    ...items.map(i => ({ groupId: null, productId: i.productId, quantity: i.quantity, packQuantity: i.collectionQuantity ?? 1 })),
    ...combos.flatMap(g => g.lines.map(i => ({
      groupId: g.id, productId: i.productId, quantity: i.quantity, packQuantity: i.packQuantity ?? i.collectionQuantity ?? 1,
    }))),
  ];
  useEffect(() => {
    if (promoEligibleSubtotal <= 0) {
      setAppliedPromo(null);
      setAppliedRedemption(null);
      setRedeemInput("");
    }
  }, [promoEligibleSubtotal]);
  const [retryTotals, setRetryTotals] = useState(0);
  const [pricingError, setPricingError] = useState("");
  const [storeTotal, setStoreTotal] = useState<{ key: string; finalTotal: number; promo: number; rewards: number; used: number } | null>(null);
  const totalsKey = JSON.stringify([reviewedLines, combos.map(g => [g.revision, g.result?.totalToPay]),
    items.map(i => [i.id, i.lineTotal]), cartTotal, promoEligibleSubtotal, shippingFee, fulfillment,
    appliedPromo?.code, appliedRedemption?.points, isAuthenticated, email, couponPass?.token, retryTotals]);
  const canQuote = detailsConfirmed && !cartSaving && !orderId && !cartEmpty && cartChecked && !storeCartFailed
    && (fulfillment !== "TUMABODA_DELIVERY" || (!!quotePreview && !quoteChecking));
  useEffect(() => {
    if (!canQuote) return;
    let cancelled = false;
    setPricingError("");
    setStoreTotal(null);
    const proof = passFields();
    void (async () => {
      try {
        const res = await apiFetch("/api/v1/cart/totals", { method: "POST", session: true, auth: true,
          json: { deliveryFee: shippingFee, promoCode: appliedPromo?.code, redeemPoints: appliedRedemption?.points, ...proof } });
        const body = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok || !body || body.finalTotal == null) {
          if (proof.couponToken && /verify|expired|timed out/i.test(body?.message ?? "")) {
            resetGuestPass();
            toast.error("Verify your email again to apply rewards.");
            return;
          }
          throw new Error(body?.message || "We couldn't confirm the total. Please try again.");
        }
        const finalTotal = Number(body.finalTotal);
        const promo = Number(body.promoDiscount ?? 0);
        const rewards = Number(body.pointsDiscount ?? 0);
        const used = Number(body.pointsUsed ?? 0);
        if (appliedPromo && !(promo > 0)) throw new Error("This code no longer applies. Remove it to continue.");
        if (appliedRedemption && (!(rewards > 0) || !(used > 0))) throw new Error("Remove the coupons and check your rewards again.");
        if (!Number.isFinite(finalTotal) || finalTotal <= 0 || !Number.isFinite(promo + rewards)
            || Math.abs(finalTotal - (cartTotal + shippingFee - promo - rewards)) > 0.005) {
          throw new Error("Your cart total changed. Review the cart before paying.");
        }
        setStoreTotal({ key: totalsKey, finalTotal, promo, rewards, used });
      } catch (e) {
        if (!cancelled) setPricingError(e instanceof Error ? e.message : "Could not confirm the total.");
      }
    })();
    return () => { cancelled = true; };
    // totalsKey includes every pricing input, including the verified guest identity.
  }, [totalsKey, canQuote]);
  const quote = storeTotal?.key === totalsKey ? storeTotal : null;
  const readyToPay = canQuote && !!quote && !pricingError && !promoChecking && !redeemChecking && !reopening;
  const total = quote?.finalTotal ?? cartTotal + shippingFee - (appliedPromo?.discount ?? 0) - (appliedRedemption?.discount ?? 0);
  const shippingLabel =
    fulfillment === "PICKUP"
      ? "Pickup at shop"
      : fulfillment === "TUMABODA_DELIVERY"
        ? "Fulfilled by TumaBoda"
        : isHandDelivery
          ? "Hand delivery by our own team"
          : "Courier — to be confirmed";
  const shippingValue =
    fulfillment === "PICKUP"
      ? "Free"
      : fulfillment === "TUMABODA_DELIVERY"
        ? quotePreview
          ? quotePreview.mode === "POD"
            ? `${fmt(quotePreview.feeKes)} on delivery`
            : fmt(quotePreview.feeKes)
          : quoteChecking
            ? "Calculating…"
            : "Pending"
        : isHandDelivery
          ? qualifiesForFreeCbdDelivery
            ? "Free"
            : fmt(cbdHandDeliveryFeeKes)
          : "To be confirmed";

  // paddingTop reserves room for LaunchBanner (z-[250], above this modal's z-[100]) — without it,
  // the banner overlapped this modal's own header ("Secure checkout") since a fixed full-screen
  // overlay like this one is outside document flow and doesn't benefit from the body-level
  // padding styles.css reserves for normal pages.
  const brandStyle = {
    ["--brand-ring" as string]: BRAND,
    paddingTop: "var(--launch-banner-h, 0px)",
  } as React.CSSProperties;
  const deliveryChoiceMade = fulfillment === "PICKUP" || wantsDelivery === true;

  // After every hook (React needs the same hooks on every render).
  if ((waitingForStore || resuming) && payState === "idle") {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background" style={brandStyle} role="status" data-testid="checkout-loading">
        <p className="text-sm text-muted-foreground">Loading your cart...</p>
      </div>
    );
  }
  if (loadFailed && payState === "idle") {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-background px-6 text-center" style={brandStyle} data-testid="checkout-load-failed">
        <p className="text-sm">We could not load your cart. Check your connection and try again.</p>
        <button type="button" onClick={() => void refreshCart()} className="rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Try again
        </button>
      </div>
    );
  }
  if (items.length === 0 && combos.length === 0 && payState === "idle") return null;
  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-background"
      style={brandStyle}
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
    >
      {totalMismatch && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="total-mismatch-title" data-testid="total-mismatch">
          <div className="w-full max-w-md rounded-2xl bg-background p-6 shadow-xl">
            <h2 id="total-mismatch-title" className="font-display text-xl">The total is different</h2>
            <p className="mt-2 text-sm text-muted-foreground">You were shown {fmt(totalMismatch.shown)}, but your order comes to {fmt(totalMismatch.actual)}. We have not sent anything to M-Pesa yet.</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              <button type="button" onClick={payNewTotal} className="flex-1 rounded-full px-5 py-3 text-sm font-semibold text-white" style={{ backgroundColor: BRAND }}>
                Pay Ksh {Math.round(totalMismatch.actual).toLocaleString("en-KE")}
              </button>
              <button type="button" disabled={reopening} onClick={editCheckout} className="flex-1 rounded-full border border-border px-5 py-3 text-sm font-semibold">
                Go back
              </button>
            </div>
          </div>
        </div>
      )}
      {comboConflict && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="combo-conflict-title">
          <div className="w-full max-w-md rounded-2xl bg-background p-6 shadow-xl">
            <h2 id="combo-conflict-title" className="font-display text-xl">The price of your combos changed</h2>
            <p className="mt-2 text-sm text-muted-foreground">{comboConflict.message}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {comboConflict.groups.map((g) => (
                <li key={g.groupId} className="flex justify-between gap-3">
                  <span>{g.name}</span>
                  {g.result && <span className="tabular-nums">{fmt(g.result.totalToPay)}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-3 flex justify-between border-t border-border pt-2 text-sm font-semibold">
              <span>Combos now</span><span className="tabular-nums">{fmt(comboConflict.comboTotal)}</span>
            </p>
            {comboConflict.comboTotalShown != null && (
              <p className="flex justify-between text-xs text-muted-foreground"><span>You were shown</span><span className="tabular-nums">{fmt(comboConflict.comboTotalShown)}</span></p>
            )}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              <button type="button" onClick={agreeToNewComboPrice} className="flex-1 rounded-full px-5 py-3 text-sm font-semibold text-white" style={{ backgroundColor: BRAND }}>
                I agree, continue to pay
              </button>
              <button type="button" onClick={() => { setComboConflict(null); navigate("/cart"); }} className="flex-1 rounded-full border border-border px-5 py-3 text-sm font-semibold">
                Back to cart
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Header */}
      <header
        className="flex items-center justify-between border-b border-border px-4 py-4 sm:px-8"
        style={{ backgroundColor: BRAND }}
      >
        <div className="flex items-center gap-3 text-white">
          <ShieldCheck className="h-5 w-5" />
          <span className="font-display text-lg sm:text-xl">Secure checkout</span>
        </div>
        <button
          type="button"
          onClick={close}
          className="rounded-full p-2 text-white/90 transition hover:bg-white/10"
          aria-label="Close checkout"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Step indicator */}
      <div className="border-b border-border bg-card/50">
        <div className="mx-auto flex max-w-2xl items-center justify-center gap-3 px-4 py-3 text-xs sm:text-sm">
          {/* shortLabel on mobile — three full labels ("3. Delivery & payment" is the long one)
              overflow a 375px-wide bar; HANDOFF.md already documents this exact regression once
              before, when the indicator briefly went from 2 steps to 3. */}
          <StepDot active={step === "contact"} done={step !== "contact"} label="1. Contact" shortLabel="Contact" />
          <span className="h-px w-6 bg-border sm:w-16" />
          <StepDot active={step === "confirm"} done={step === "delivery"} label="2. Confirm items" shortLabel="Items" />
          <span className="h-px w-6 bg-border sm:w-16" />
          <StepDot active={step === "delivery"} done={false} label="3. Delivery & payment" shortLabel="Delivery" />
        </div>
      </div>

      {/* Body */}
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
          <RewardDeliveryBanners topOffsetClassName="top-[104px]" />
          <div className={`mb-4 ${REWARD_BANNER_SPACER_CLASS}`} aria-hidden="true" />
          {step === "contact" && (
            <form onSubmit={handleContactSubmit} className="space-y-5">
              <div>
                <h2 className="font-display text-2xl text-foreground">Almost There — Let's Get Your Order Ready</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {isAuthenticated ? (
                    "A few details, then tell us where — we'll show you what's available."
                  ) : (
                    <>
                      You're checking out as a guest.{" "}
                      <Link
                        to="/account/login?redirect=/checkout"
                        className="font-semibold underline"
                        style={{ color: BRAND }}
                      >
                        Sign in
                      </Link>{" "}
                      for a faster checkout and a smoother shopping experience next time.
                    </>
                  )}
                </p>
                {!isAuthenticated && (
                  <label className="mt-3 flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={rememberGuest}
                      onChange={(e) => {
                        setRememberGuest(e.target.checked);
                        if (!e.target.checked) {
                          setSavedGuestShortcut(null);
                          try { forgetGuest(); }
                          catch { toast.error("Please clear saved site data in your browser."); }
                        }
                      }} />
                    <span>Remember my contact and delivery details on this device for 30 days.
                      <span className="block text-xs text-muted-foreground">
                        {rememberGuest ? "Untick to forget saved details on this device." : "Leave unticked on a shared device."}
                      </span>
                    </span>
                  </label>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelCls}>Full name</label>
                  <input
                    className={inputCls}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jane Wanjiru"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Email</label>
                  <input
                    type="email"
                    className={inputCls}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                {/* Phone numbers are collected later — the TumaBoda delivery-contact number (for
                    orders that need one) on the delivery-details step, and the M-Pesa number on
                    its own payment step right after, pre-filled from whichever TumaBoda number
                    was already typed since most customers use the same line for both. See those
                    two steps for both fields. */}
              </div>

              <button
                type="submit"
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:opacity-90"
                style={{ backgroundColor: BRAND }}
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          {step === "confirm" && (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => setStep("contact")}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground shadow-sm transition hover:bg-secondary"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>

              <div>
                <h2 className="font-display text-2xl text-foreground">Get Your Order Right</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {items.length ? "Check quantities and pack sizes. Add colour or model details where needed." : "Review your combos and the quantities in each one."}
                </p>
              </div>

              <div className="space-y-3">
                {items.map((it) => (
                  <div key={it.id} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary">
                        {it.primaryImageUrl ? (
                          <img src={cloudinaryOptimized(it.primaryImageUrl, 200)} alt={it.productName} className="h-full w-full object-cover" />
                        ) : (
                          <div className="h-full w-full bg-muted" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-sm text-foreground">{it.productName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{it.collectionQuantity
                          ? `${it.quantity} × ${it.collectionName ?? "pack"} of ${it.collectionQuantity} · ${it.totalUnits ?? it.quantity * it.collectionQuantity} units`
                          : `Qty: ${it.quantity}`} · {fmt(it.lineTotal)}</p>
                        {it.size ? (
                          <span
                            className="mt-1.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                            style={{ backgroundColor: `${BRAND}1a`, color: BRAND }}
                          >
                            Size: {it.size}
                          </span>
                        ) : (
                          <p className="mt-1.5 text-xs text-muted-foreground/70">No size options for this item</p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3">
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Specific colour, size, or model you want? <span className="font-normal normal-case">(optional)</span>
                      </label>
                      <input
                        type="text"
                        value={itemNotes[noteKeyFor(it)] ?? ""}
                        onChange={(e) => updateItemNote(noteKeyFor(it), e.target.value)}
                        placeholder="e.g. khaki, or &quot;No. 14&quot; model"
                        maxLength={200}
                        className={inputCls}
                      />
                    </div>
                  </div>
                ))}
                {combos.map((g, groupIndex) => (
                  <div key={g.id} className="rounded-xl border border-border bg-card p-4" data-testid="checkout-combo">
                    <p className="text-xs font-semibold text-accent">Combo {groupIndex + 1} · {fmt(g.result?.totalToPay ?? 0)}</p>
                    <p className="font-display text-sm text-foreground">{g.name}</p>
                    {g.result && g.result.saving > 0 && <p className="text-xs">Save {fmt(g.result.saving)}</p>}
                    <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {g.lines.map((l) => (
                        <li key={l.id}>
                          {l.productName}
                          {l.collectionName ? ` · ${cartPackName(l.collectionName, l.collectionQuantity ?? l.packQuantity, l.unit)}` : ""} · Qty: {l.quantity}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setStep("delivery")}
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:opacity-90"
                style={{ backgroundColor: BRAND }}
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {step === "delivery" && !detailsConfirmed && payState === "idle" && (
            <>
            <form onSubmit={handleDeliveryDetailsSubmit} className="space-y-5">
              <button
                type="button"
                onClick={() => setStep("confirm")}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground shadow-sm transition hover:bg-secondary"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>

              <div>
                <h2 className="font-display text-2xl text-foreground">How Would You Like to Receive Your Order?</h2>
                <p className="mt-1 text-sm text-muted-foreground">Choose your preferred option to see the details we need.</p>
              </div>

              {/* One-tap shortcut for a returning guest — see applySavedGuestDetails. Only shown
                  before anything's been chosen yet, so it can't linger after it's no longer
                  relevant. */}
              {savedGuestShortcut && !deliveryChoiceMade && !resolvedAddress && !showCountyFallback && (
                <div className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm" style={{ borderColor: BRAND, backgroundColor: `${BRAND}0d` }}>
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">Use your details from last time?</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {savedGuestShortcut.fulfillment === "PICKUP"
                        ? "Pick up at our shop"
                        : savedGuestShortcut.resolvedAddress?.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={applySavedGuestDetails}
                    className="shrink-0 rounded-full px-4 py-2 text-xs font-semibold text-white"
                    style={{ backgroundColor: BRAND }}
                  >
                    Use these
                  </button>
                </div>
              )}

              {/* Step 1 of this page: pickup vs. delivery, always asked first — everything else
                  below reveals progressively based on this and, for delivery, the destination.
                  Collapses to a one-line summary once chosen, same accordion pattern as the
                  address/Manual-Delivery stages below, so the page doesn't keep showing a
                  decision that's already made. */}
              {deliveryChoiceMade ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Delivery method</p>
                    <p className="truncate font-medium text-foreground">
                      {fulfillment === "PICKUP" ? "Pick up at our shop" : "Have it delivered"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setWantsDelivery(null);
                      setFulfillment(null);
                      setResolvedAddress(null);
                      setAddressText("");
                      setGpsFallback(null);
                      setCounty("");
                      setShowCountyFallback(false);
                      if (city.trim() && city.trim() === lastCityGuessRef.current) setCity("");
                      clearUntouchedCourierSuggestion();
                    }}
                    className="shrink-0 text-xs font-semibold underline underline-offset-2"
                  >
                    Change
                  </button>
                </div>
              ) : (
                // Reaching this branch already means neither choice is made yet (that's what
                // !deliveryChoiceMade means), so neither card can legitimately be "active" here —
                // the collapsed summary above takes over as soon as one is.
                <div className="grid gap-3 sm:grid-cols-2">
                  <FulfillmentCard
                    active={false}
                    onClick={() => {
                      setWantsDelivery(false);
                      setFulfillment("PICKUP");
                    }}
                    icon={<Store className="h-5 w-5" />}
                    title="Pick Up at Our Shop"
                    desc="Collect your order directly from our shop — no delivery fee."
                  />
                  <FulfillmentCard
                    active={false}
                    onClick={() => {
                      setWantsDelivery(true);
                      setFulfillment(null);
                    }}
                    icon={<Truck className="h-5 w-5" />}
                    title="Have It Delivered"
                    desc="Tell us where you'd like your order delivered, and we'll show you the available delivery options."
                  />
                </div>
              )}

              {wantsDelivery === true && (
                <div ref={deliverySearchSectionRef} className="space-y-4">
                  {!resolvedAddress && !showCountyFallback && (
                    <div>
                      {!gpsFallback && (
                        <>
                          <label htmlFor="delivery-search" className="block text-base font-semibold">
                            Where should we deliver?
                          </label>
                          <p className="mb-2 mt-1 text-sm text-muted-foreground">
                            Type your estate, town or a nearby landmark. Then choose a place from the list.
                          </p>
                        </>
                      )}
                      {gpsFallback ? (
                        <GpsConfirmPrompt
                          description={gpsFallback.description}
                          onConfirm={() => {
                            setResolvedAddress({
                              description: gpsFallback.description,
                              placeId: null,
                              latitude: gpsFallback.latitude,
                              longitude: gpsFallback.longitude,
                              county: gpsFallback.county,
                            });
                            setGpsFallback(null);
                          }}
                          onReject={() => setGpsFallback(null)}
                        />
                      ) : (
                        <AddressAutocompleteInput
                          value={addressText}
                          onChange={setAddressText}
                          onSelect={(addr) => {
                            setResolvedAddress(addr);
                            if (addr.county) setCounty(addr.county);
                          }}
                          id="delivery-search"
                          placeholder="e.g. Yaya Centre or Westlands"
                        />
                      )}
                      {!gpsFallback && (
                        <button type="button" onClick={useMyLocation} disabled={locatingMe}
                          className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-primary/40 px-3 text-sm font-semibold text-primary disabled:opacity-60">
                          <Truck className="h-4 w-4" /> {locatingMe ? "Locating…" : "Use my current location"}
                        </button>
                      )}
                      <div className="mt-3 border-t border-border pt-3">
                        <button
                          type="button"
                          onClick={() => setShowCountyFallback(true)}
                          className="min-h-11 text-sm font-semibold text-foreground underline underline-offset-2"
                        >
                          Can't find your address? Pick your county instead →
                        </button>
                      </div>
                    </div>
                  )}

                  {(resolvedAddress || showCountyFallback) && (
                    <div ref={coverageResultSectionRef} className="space-y-4">
                      {/* County wasn't attached to the resolved address (TumaBoda's live proxy
                          didn't have a close-enough seeded-area match) or the customer skipped
                          straight to the county fallback above — confirm it before checking
                          coverage, rather than guessing. */}
                      {!county.trim() && (
                        <div>
                          <label className={labelCls}>
                            {resolvedAddress ? "Confirm your county" : "County"} <span className="text-destructive">*</span>
                          </label>
                          <CountySelect value={county} onChange={setCounty} placeholder="Select county…" />
                        </div>
                      )}

                      {coverageChecking && (
                        <p className="text-xs text-muted-foreground">Checking delivery options for your area…</p>
                      )}

                      {/* Nairobi CBD only: a real choice between our own hand delivery and TumaBoda,
                          shown before either card so it reads as a decision, not an afterthought.
                          Only appears while TumaBoda is still the (default, unconfirmed) resolution —
                          once the customer's explicitly picked Manual Delivery some other way, this
                          stays out of their way. */}
                      {isCbd && covered === true && fulfillment === "TUMABODA_DELIVERY" && (
                        <div className="rounded-2xl border border-border bg-card p-4 text-sm">
                          <p className="mb-3 font-semibold text-foreground">
                            Nairobi CBD — how should this be delivered?
                          </p>
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() => {
                                setFulfillment("MANUAL_DELIVERY");
                                setCourierType("HAND_DELIVERY");
                                setCourierServiceName("Moments Packaging (in-house)");
                              }}
                              className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 text-left transition hover:border-foreground/30 hover:bg-secondary"
                            >
                              <span className="flex items-center gap-3">
                                <PackageCheck className="h-5 w-5 shrink-0" style={{ color: BRAND }} />
                                <span>
                                  <span className="block text-sm font-semibold text-foreground">
                                    Hand delivery by our own team
                                  </span>
                                  <span className="block text-xs text-muted-foreground">
                                    {cbdHandDeliveryLabel}
                                  </span>
                                </span>
                              </span>
                              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </button>
                            <div className="flex items-center gap-2 rounded-xl border border-transparent px-4 py-1 text-xs text-muted-foreground">
                              <Truck className="h-3.5 w-3.5 shrink-0" />
                              Or keep the TumaBoda option shown below — its exact fee is quoted there.
                            </div>
                          </div>
                        </div>
                      )}

                      {tumabodaNote && fulfillment !== "TUMABODA_DELIVERY" && (
                        <SoftNote message={tumabodaNote} onDismiss={() => setTumabodaNote(null)} />
                      )}

                      {/* Resolved TumaBoda path — branded per the client's explicit call. Covered
                          areas default here; uncovered areas fall to Manual below instead. */}
                      {covered === true && fulfillment === "TUMABODA_DELIVERY" && (
                        <div className="relative overflow-hidden rounded-2xl border border-border text-sm">
                          {/* Real photo, not a logo/icon — a rider actually delivering reads as trust
                              far better than a mark, per the client's explicit call. Runs full-bleed
                              behind the whole card (not just a header strip) so it reads as the card's
                              background, not a thumbnail — the gradient keeps every line of text and
                              every field beneath it legible regardless of how tall the card grows. */}
                          {tumaBodaPartner && (
                            <img
                              src={tumaBodaPartner.photo}
                              alt={`${tumaBodaPartner.name} rider delivering`}
                              className="absolute inset-0 h-full w-full object-cover object-top"
                            />
                          )}
                          <div
                            className="absolute inset-0"
                            style={
                              tumaBodaPartner
                                ? {
                                    backgroundImage:
                                      "linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.12) 14%, transparent 30%, transparent 30%, color-mix(in oklab, var(--background) 70%, transparent) 42%, var(--background) 50%)",
                                  }
                                : { backgroundColor: "hsl(var(--secondary) / 0.3)" }
                            }
                          />
                          <div className="relative">
                          {tumaBodaPartner ? (
                            // Extra top padding, not just the label's own height, so the photo gets a
                            // genuinely clear, unobstructed band before the fade starts (per client
                            // request — "clear at the top... fades as it goes downwards").
                            <div className="flex items-center gap-2 p-4 pb-28 sm:pb-32">
                              <span className="font-semibold text-white drop-shadow-sm">Fulfilled by TumaBoda</span>
                              <span
                                className="rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                                style={{ color: BRAND }}
                              >
                                Doorstep
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 p-4 pb-0">
                              <Truck className="h-4 w-4" style={{ color: BRAND }} />
                              <span className="font-semibold text-foreground">Fulfilled by TumaBoda</span>
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                                style={{ backgroundColor: `${BRAND}1a`, color: BRAND }}
                              >
                                Doorstep
                              </span>
                            </div>
                          )}
                          <div className="px-4 pb-4">
                          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3 text-sm">
                            <div className="min-w-0">
                              <p className="text-xs uppercase tracking-wide text-muted-foreground">Your delivery address</p>
                              <p className="truncate font-medium text-foreground">
                                {resolvedAddress?.description ?? county.trim() ?? ""}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setResolvedAddress(null);
                                setAddressText("");
                                setGpsFallback(null);
                                setCounty("");
                                setShowCountyFallback(false);
                                // A prior address may have already resolved fulfillment (e.g. to
                                // MANUAL_DELIVERY for an uncovered area) — without resetting this too,
                                // the auto-resolve effect below (gated on fulfillment === null) never
                                // fires again, so a second, covered address silently keeps the first
                                // address's fulfillment instead of re-resolving to TumaBoda.
                                setFulfillment(null);
                              }}
                              className="shrink-0 text-xs font-semibold underline underline-offset-2"
                            >
                              Change
                            </button>
                          </div>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-muted-foreground">Tracked delivery to your doorstep.</p>
                            <button
                              type="button"
                              onClick={() => setCourierInfoExpanded((v) => !v)}
                              className="flex shrink-0 items-center gap-0.5 text-xs font-semibold text-foreground underline underline-offset-2"
                            >
                              {courierInfoExpanded ? "Less" : "More"}
                              <ChevronDown
                                className={`h-3 w-3 transition-transform ${courierInfoExpanded ? "rotate-180" : ""}`}
                              />
                            </button>
                          </div>
                          {courierInfoExpanded && (
                            <p className="mt-1 text-muted-foreground">
                              A TumaBoda rider picks up your order and brings it straight to the address you pin
                              below. You'll see the exact delivery fee before you pay — pin your address to
                              calculate it.
                            </p>
                          )}

                          {resolvedAddress ? (
                            <div className="mt-3 space-y-3">
                              {/* Live delivery-fee preview — see the debounced quote effect above.
                                  Mode-specific copy directly answers "when am I charged for this". */}
                              <div className="rounded-xl border border-border bg-background/70 p-3 text-sm">
                                {quoteChecking ? (
                                  <p className="flex items-center gap-2 text-muted-foreground">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Calculating delivery fee…
                                  </p>
                                ) : quotePreview ? (
                                  quotePreview.mode === "POD" ? (
                                    <p>
                                      <span className="font-semibold text-foreground">
                                        Pay {fmt(quotePreview.feeKes)} via M-Pesa
                                      </span>{" "}
                                      when your rider arrives — not charged now.
                                    </p>
                                  ) : (
                                    <p>
                                      <span className="font-semibold text-foreground">
                                        {fmt(quotePreview.feeKes)} delivery fee
                                      </span>{" "}
                                      added to your total, paid now with the rest of your order.
                                    </p>
                                  )
                                ) : quoteUnavailable ? (
                                  <p className="text-destructive">
                                    TumaBoda delivery isn't available right now for this address.
                                  </p>
                                ) : null}
                              </div>
                              {/* CBD already got its own dual-choice card above (Hand Delivery vs
                                  TumaBoda) — this generic escape hatch is for every other
                                  TumaBoda-covered area, so it doesn't duplicate that choice here. */}
                              {!isCbd && (
                                <button
                                  type="button"
                                  onClick={() => setFulfillment("MANUAL_DELIVERY")}
                                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3 text-left transition hover:border-foreground/30 hover:bg-secondary"
                                >
                                  <span className="flex items-center gap-3">
                                    <PackageCheck className="h-5 w-5 shrink-0" style={{ color: BRAND }} />
                                    <span>
                                      <span className="block text-sm font-semibold text-foreground">
                                        Prefer a courier or sacco you arrange by phone?
                                      </span>
                                      <span className="block text-xs text-muted-foreground">
                                        Switch to Manual Delivery instead of TumaBoda
                                      </span>
                                    </span>
                                  </span>
                                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="mt-3">
                              <p className="mb-2 text-foreground/90">
                                <span className="font-semibold text-destructive">Required:</span> pin your exact
                                address so a rider can be sent to collect and deliver your order.
                              </p>
                              {gpsFallback ? (
                                <GpsConfirmPrompt
                                  description={gpsFallback.description}
                                  onConfirm={() => {
                                    setResolvedAddress({
                                      description: gpsFallback.description,
                                      placeId: null,
                                      latitude: gpsFallback.latitude,
                                      longitude: gpsFallback.longitude,
                                      county: gpsFallback.county,
                                    });
                                    setGpsFallback(null);
                                  }}
                                  onReject={() => setGpsFallback(null)}
                                />
                              ) : (
                                <>
                                  <label htmlFor="rider-search" className="block text-sm font-semibold">
                                    Search for your estate, town or landmark
                                  </label>
                                  <AddressAutocompleteInput
                                    value={addressText}
                                    onChange={setAddressText}
                                    onSelect={(addr) => setResolvedAddress(addr)}
                                    id="rider-search"
                                    placeholder="e.g. Yaya Centre or Westlands"
                                  />
                                  <button
                                    type="button"
                                    onClick={useMyLocation}
                                    disabled={locatingMe}
                                    className="mt-2 text-xs font-semibold underline underline-offset-2 disabled:opacity-60"
                                    style={{ color: BRAND }}
                                  >
                                    {locatingMe ? "Locating…" : "Use my current location"}
                                  </button>
                                </>
                              )}
                              <div className="mt-3 border-t border-border pt-3">
                                <button
                                  type="button"
                                  onClick={() => setFulfillment("MANUAL_DELIVERY")}
                                  className="text-xs font-semibold text-foreground underline underline-offset-2"
                                >
                                  Can't find your address? Switch to Courier delivery instead →
                                </button>
                              </div>
                            </div>
                          )}
                          </div>
                          </div>
                        </div>
                      )}

                {fulfillment === "MANUAL_DELIVERY" && (
                  <div className="space-y-4">
                    {(resolvedAddress || county.trim()) && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3 text-sm">
                        <div className="min-w-0">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Delivering to</p>
                          <p className="truncate font-medium text-foreground">
                            {resolvedAddress?.description ?? county.trim()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            // Same reset as the TumaBoda card's own "Change" button — clearing
                            // fulfillment too is what lets the auto-resolve effect above pick a
                            // fresh mode for whatever address/county comes next.
                            setResolvedAddress(null);
                            setAddressText("");
                            setGpsFallback(null);
                            setCounty("");
                            setShowCountyFallback(false);
                            setFulfillment(null);
                            // Only clear an untouched auto-fill guess — a city the customer typed
                            // or edited themselves is left alone even if it happens to still be
                            // the same text.
                            if (city.trim() && city.trim() === lastCityGuessRef.current) {
                              setCity("");
                            }
                            clearUntouchedCourierSuggestion();
                          }}
                          className="shrink-0 text-xs font-semibold underline underline-offset-2"
                        >
                          Change
                        </button>
                      </div>
                    )}
                    <div className="rounded-2xl border border-border bg-secondary/40 p-4 text-sm leading-relaxed text-foreground/90">
                      <p>
                        <span className="font-semibold">How it works:</span> we hand your parcel to a{" "}
                        <span className="font-semibold">delivery partner</span> — a bus company, sacco, or parcel
                        courier — who carries it to your town. You then collect it from their office there.
                      </p>
                      {manualDeliveryInfoExpanded && (
                        <p className="mt-2 text-muted-foreground">
                          Common delivery partners include 2NK, 4NTE, Kukena, Easy Coach, Tahmeed, G4S, and Pickup
                          Mtaani. The two short sections below help us get your parcel to the right place quickly —
                          if you're not sure about something, just leave it blank and our team will call to confirm
                          before we dispatch your order.
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setManualDeliveryInfoExpanded((v) => !v)}
                        className="mt-2 flex items-center gap-0.5 text-xs font-semibold underline underline-offset-2"
                      >
                        {manualDeliveryInfoExpanded ? "Show less" : "Read more"}
                        <ChevronDown
                          className={`h-3 w-3 transition-transform ${manualDeliveryInfoExpanded ? "rotate-180" : ""}`}
                        />
                      </button>
                    </div>

                    {/* SECTION 1 — DESTINATION. Collapses to a one-line summary once its required
                        fields are filled (destination town is often already auto-filled from the
                        address searched above) — "Edit" reopens the full field set without
                        clearing anything. */}
                    {city.trim() && hasFullName(collectorName) && !manualSection1ForceOpen ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3 text-sm">
                        <div className="min-w-0">
                          <p className="text-xs uppercase tracking-wide text-muted-foreground">Destination town</p>
                          <p className="truncate font-medium text-foreground">{city.trim()}</p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            Collected by <span className="font-medium text-foreground">{collectorName.trim()}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setManualSection1ForceOpen(true)}
                          className="shrink-0 text-xs font-semibold underline underline-offset-2"
                        >
                          Edit
                        </button>
                      </div>
                    ) : (
                      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                        <div className="mb-3 flex items-baseline justify-between gap-2">
                          <h3 className="font-display text-lg text-foreground">1. Where do you need it delivered?</h3>
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Your side
                          </span>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="sm:col-span-2">
                            <label className={labelCls}>
                              Destination town <span className="text-destructive">*</span>
                            </label>
                            <input
                              className={inputCls}
                              required
                              value={city}
                              onChange={(e) => setCity(e.target.value)}
                              placeholder="e.g. Nyeri, Meru, Eldoret"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className={labelCls}>
                              Who will collect it? (full name) <span className="text-destructive">*</span>
                            </label>
                            <input
                              className={inputCls}
                              required
                              value={collectorName}
                              onChange={(e) => setCollectorName(e.target.value)}
                              placeholder="e.g. Jane Wanjiru"
                            />
                            <p className="mt-1 text-xs text-muted-foreground">
                              This name is checked at the destination office before your parcel is handed over —
                              enter the full name (first and last) of whoever will actually pick it up, even if
                              that's someone other than you.
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <label className={labelCls}>Where you'll collect your parcel (optional)</label>
                            <input
                              className={inputCls}
                              value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              placeholder="e.g. 2NK Nyeri town office, Easy Coach Eldoret stage"
                            />
                            <p className="mt-1 text-xs text-muted-foreground">
                              The office nearest you where you'll pick up your parcel once it arrives. Not sure
                              which one? Leave blank — we'll call to confirm with you.
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <label className={labelCls}>Postal code (optional)</label>
                            <input
                              className={inputCls}
                              value={postalCode}
                              onChange={(e) => setPostalCode(e.target.value)}
                              placeholder="00100"
                            />
                          </div>
                        </div>
                      </section>
                    )}

                    {/* SECTION 2 — DISPATCH */}
                    <section ref={manualSection2Ref} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                      {courierType === "HAND_DELIVERY" ? (
                        // Nothing to pick here — it's our own team, not a third-party courier/sacco,
                        // so there's no "which company" question to ask.
                        <div className="flex items-start gap-3">
                          <PackageCheck className="h-5 w-5 shrink-0" style={{ color: BRAND }} />
                          <div>
                            <h3 className="font-display text-lg text-foreground">Hand delivery by our own team</h3>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {qualifiesForFreeCbdDelivery ? (
                                <>
                                  <span className="font-semibold text-foreground">Free</span> — your order
                                  already qualifies ({fmt(cbdFreeDeliveryThresholdKes)}+). You won't be charged
                                  anything for delivery.
                                </>
                              ) : (
                                <>
                                  <span className="font-semibold text-foreground">
                                    {fmt(cbdHandDeliveryFeeKes)} delivery fee
                                  </span>{" "}
                                  — added to your total, paid now with the rest of your order. Free on orders of{" "}
                                  {fmt(cbdFreeDeliveryThresholdKes)} or more.
                                </>
                              )}
                            </p>
                            {/* A sacco/courier picker doesn't make sense for a CBD hop — those exist
                                for inter-town transport. TumaBoda is the only other real option here. */}
                            <button
                              type="button"
                              onClick={() => {
                                setFulfillment("TUMABODA_DELIVERY");
                                setCourierType("");
                                setCourierServiceName("");
                              }}
                              className="mt-2 text-xs font-semibold underline underline-offset-2"
                            >
                              Not what you wanted? Switch back to TumaBoda
                            </button>
                          </div>
                        </div>
                      ) : (
                      <>
                      <div className="mb-3 flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-lg text-foreground">
                          2. Which delivery partner should send it from Nairobi?
                        </h3>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Our side
                        </span>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <div className={labelCls}>
                            How should it be sent? <span className="text-destructive">*</span>
                          </div>
                          {/* Boxed like a real required field (same weight as the text inputs
                              around it), not a loose row of filter-style tags that reads as
                              optional — an amber outline nudges toward picking one until they do,
                              without looking like a hard validation error before they've tried. */}
                          <div
                            className={`rounded-lg border p-3 transition ${
                              courierType ? "border-border" : "border-amber-400/70 bg-amber-50/60 dark:bg-amber-950/10"
                            }`}
                          >
                            <div className="flex flex-wrap gap-2">
                              {(
                                [
                                  { v: "MATATU", label: "Sacco / Matatu / SGR" },
                                  { v: "PARCEL_SERVICE", label: "Parcel Service" },
                                  { v: "BOLT_SEND", label: "Bolt / Uber" },
                                  { v: "RIDER", label: "Boda / Rider" },
                                  { v: "OTHER", label: "Other" },
                                ] as { v: CourierType; label: string }[]
                              ).map((c) => (
                                <button
                                  key={c.v}
                                  type="button"
                                  onClick={() => {
                                    setCourierType(c.v);
                                    // An explicit pick means whatever was suggested no longer
                                    // reflects the customer's own choice — drop the "suggested"
                                    // hint so it doesn't misdescribe a manually-made pick.
                                    setCourierSuggestionSource(null);
                                    lastCourierSuggestionRef.current = null;
                                  }}
                                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                    courierType === c.v
                                      ? "border-transparent text-white"
                                      : "border-border bg-background text-foreground hover:bg-secondary"
                                  }`}
                                  style={courierType === c.v ? { backgroundColor: BRAND } : undefined}
                                >
                                  {c.label}
                                </button>
                              ))}
                            </div>
                            {!courierType && (
                              <p className="mt-2 text-xs font-medium text-amber-800 dark:text-amber-300">
                                Pick one — we need this to arrange your delivery.
                              </p>
                            )}
                          </div>
                          {courierSuggestionSource && (
                            <p className="mt-1.5 text-xs text-muted-foreground">
                              {courierSuggestionSource === "HISTORY"
                                ? "Suggested from other customers' past orders to this town"
                                : "Suggested based on commonly known routes to this town"}{" "}
                              — feel free to change it.
                            </p>
                          )}
                          {city.trim().toLowerCase().includes("nairobi") && (
                            <p className="mt-1.5 text-xs text-muted-foreground">
                              Delivery via matatu to Nairobi-area addresses is typically around
                              KES 200 — the exact courier and fee will be confirmed with you by
                              phone before dispatch.
                            </p>
                          )}
                        </div>

                        <div>
                          <label className={labelCls}>
                            Which company? <span className="text-destructive">*</span>
                          </label>
                          <input
                            className={inputCls}
                            required
                            value={courierServiceName}
                            onChange={(e) => {
                              setCourierServiceName(e.target.value);
                              setCourierSuggestionSource(null);
                              lastCourierSuggestionRef.current = null;
                            }}
                            placeholder="e.g. 2NK, 4NTE, Kukena, Easy Coach, Tahmeed, G4S, Pickup Mtaani"
                            list="courier-suggestions"
                          />
                          <datalist id="courier-suggestions">
                            <option value="2NK Sacco" />
                            <option value="4NTE Sacco" />
                            <option value="Kukena Sacco" />
                            <option value="Easy Coach" />
                            <option value="Tahmeed" />
                            <option value="Mash Poa" />
                            <option value="Modern Coast" />
                            <option value="Guardian Coach" />
                            <option value="Climax Coach" />
                            <option value="G4S Courier" />
                            <option value="Pickup Mtaani" />
                            <option value="Wells Fargo Courier" />
                            <option value="Not sure — please call me" />
                          </datalist>
                          <p className="mt-1 text-xs text-muted-foreground">
                            The bus company, sacco, or courier that will carry your parcel — e.g. a sacco, bus
                            service, or parcel courier. Not sure yet? Type <em>"Not sure — call me"</em> and our
                            staff will help.
                          </p>
                        </div>

                        <div>
                          <label className={labelCls}>Where should we drop it off in Nairobi? (optional)</label>
                          <input
                            className={inputCls}
                            value={courierStageOrOffice}
                            onChange={(e) => setCourierStageOrOffice(e.target.value)}
                            placeholder="e.g. 2NK Accra Road, Machakos Country Bus stage, Easy Coach River Road"
                          />
                          <p className="mt-1 text-xs text-muted-foreground">
                            Extra detail for our team, if you happen to know it — just leave this blank if you don't.
                          </p>
                        </div>

                        <div className="rounded-md border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                          <strong>Transport cost is paid directly to the sacco / courier</strong> on collection (or at
                          dispatch — we'll confirm by phone). It is separate from your product total below.
                        </div>
                      </div>
                      </>
                      )}
                    </section>
                  </div>
                )}
                    </div>
                  )}
                </div>
              )}

              {fulfillment === "PICKUP" && (
                <div ref={pickupSectionRef} className="rounded-2xl border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
                  No delivery fee — we'll prepare your order and call you when it's ready for pickup at our shop.
                  <label className="mt-3 flex cursor-not-allowed items-center gap-2.5 rounded-xl border border-dashed border-border bg-background/50 px-3 py-2.5 opacity-60">
                    <input type="checkbox" disabled className="h-4 w-4 rounded border-border" />
                    <span className="text-xs">
                      <span className="font-medium">Pay in cash at pickup</span>
                      <span className="ml-1.5 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                        Coming soon
                      </span>
                    </span>
                  </label>

                  {/* Purely for supply-chain/procurement insight — never used for fulfillment,
                      since a pickup order is collected in person regardless of where the
                      customer lives. Deliberately optional and skippable, not framed as a
                      requirement, same weight as choosing to enter it or not. */}
                  <div className="mt-3 rounded-xl border border-dashed border-border bg-background/50 p-3">
                    <p className="text-xs font-medium text-foreground">
                      Optional: where are you located?
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Helps us stock what your area needs — doesn't affect your pickup, and you're
                      welcome to skip it.
                    </p>
                    <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                      <input
                        className={inputCls}
                        placeholder="Area / town (e.g. Kilimani)"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                      />
                      <CountySelect value={county} onChange={setCounty} placeholder="County (optional)" />
                    </div>
                  </div>
                </div>
              )}

              {fulfillment && (
                <div className="rounded-2xl border border-border bg-secondary/30 p-4">
                  <label className="flex items-start gap-2.5 text-sm text-foreground/90">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-border"
                      checked={etrRequested}
                      onChange={(e) => setEtrRequested(e.target.checked)}
                    />
                    <span>
                      <span className="font-medium">Send Me My ETR & Tax Documents</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        Check this option and provide a valid, reachable email address to receive your ETR
                        (KRA-compliant receipt), tax invoice, and receipt by email. We'll send all three documents
                        together as soon as your ETR is uploaded. Your ETR will remain available for re-download or
                        resend for 2 months.
                      </span>
                    </span>
                  </label>
                  {etrRequested && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className={labelCls}>Send documents to</label>
                        <input
                          type="email"
                          className={inputCls}
                          required
                          value={documentsEmail}
                          onChange={(e) => setDocumentsEmail(e.target.value)}
                          placeholder="you@example.com"
                        />
                        {email.trim() && documentsEmail === email.trim() ? (
                          <p className="mt-1 text-xs text-muted-foreground">Same as your contact email — edit if you'd like documents sent elsewhere.</p>
                        ) : email.trim() && documentsEmail !== email.trim() ? (
                          <button
                            type="button"
                            className="mt-1 text-xs font-medium text-accent underline underline-offset-2"
                            onClick={() => setDocumentsEmail(email.trim())}
                          >
                            Use my email ({email.trim()})
                          </button>
                        ) : null}
                      </div>
                      <div>
                        <label className={labelCls}>Your KRA PIN (optional)</label>
                        <input
                          className={inputCls}
                          value={taxInvoiceKraPin}
                          onChange={(e) => {
                            setKraPinPrefilled(false);
                            setTaxInvoiceKraPin(e.target.value.toUpperCase());
                          }}
                          placeholder="A123456789Z"
                          maxLength={11}
                        />
                        {kraPinPrefilled && taxInvoiceKraPin && (
                          <span className="mt-1 block text-xs text-muted-foreground">
                            Prefilled from your business profile — edit if you'd like to use a different PIN.
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {fulfillment === "TUMABODA_DELIVERY" && (
                <div>
                  <label className={labelCls}>Phone number for delivery contact</label>
                  <input
                    className={inputCls}
                    required
                    value={tumabodaPhone}
                    onChange={(e) => setTumabodaPhone(e.target.value)}
                    placeholder="0712 345 678 or 0112 345 678"
                    inputMode="tel"
                  />
                  <p className="mt-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs font-medium text-foreground/90">
                    This number will be given directly to TumaBoda, our delivery partner, so
                    their rider can contact you about this delivery. We'll
                    also fill it in as your M-Pesa number at payment, where you can change it. See our{" "}
                    <a href="/privacy" target="_blank" rel="noreferrer" className="underline">
                      Privacy Policy
                    </a>
                    .
                  </p>
                </div>
              )}

              {fulfillment === "TUMABODA_DELIVERY" && !isValidKenyanPhone(tumabodaPhone) && (
                <p className="text-sm text-muted-foreground">Enter a complete 07 or 01 delivery number before continuing.</p>
              )}
              <ConsentCheckbox
                checked={consent}
                onCheckedChange={setConsent}
                purpose="process and deliver my order"
                className="mt-2"
              />

              <button
                type="submit"
                disabled={
                  !consent || cartSaving ||
                  (fulfillment === "TUMABODA_DELIVERY" && !isValidKenyanPhone(tumabodaPhone))
                }
                className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:opacity-90 disabled:opacity-60"
                style={{ backgroundColor: BRAND }}
              >
                {cartSaving ? "Updating cart…" : "Continue to payment"} <ArrowRight className="h-4 w-4" />
              </button>
            </form>
            {/* Full-bleed breakout — the rest of this step is capped at max-w-2xl for readable line
                length, but the horizontally-scrolling product strip benefits from the full modal
                width instead of being squeezed into that same narrow column. */}
            <div className="mt-6 w-screen ml-[calc(50%-50vw)] mr-[calc(50%-50vw)] px-4 sm:px-6">
              <QuickAddProductStrip wrap />
            </div>
            </>
          )}

          {step === "delivery" && (detailsConfirmed || payState !== "idle") && (
            <div className="space-y-6">
              {payState === "idle" && (
                <>
                  <button
                    type="button"
                    disabled={reopening} onClick={editCheckout}
                    className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground shadow-sm transition hover:bg-secondary"
                  >
                    <ArrowLeft className="h-4 w-4" /> Edit order details
                  </button>

                  <div>
                    <h2 className="font-display text-2xl text-foreground">Review &amp; pay</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Enter the number to receive your M-Pesa payment prompt on.
                    </p>
                  </div>

                  <div>
                    <label className={labelCls} htmlFor="mpesa-phone">Phone (M-Pesa)</label>
                    <input
                      id="mpesa-phone"
                      className={inputCls}
                      required
                      value={phone}
                      onChange={(e) => {
                        payerEdited.current = true;
                        setPhone(e.target.value);
                        setPhoneError(false);
                      }}
                      placeholder="0712 345 678 or 0112 345 678"
                      inputMode="tel"
                      aria-invalid={phoneError}
                      aria-describedby={phoneError ? "mpesa-phone-error" : undefined}
                    />
                    {fulfillment === "TUMABODA_DELIVERY" && (
                      <div className="mt-2 text-sm">
                        <p>Rider contact: {tumabodaPhone}</p>
                        {normalizePhone(phone) !== normalizePhone(tumabodaPhone) && (
                          <button type="button" className="min-h-11 font-semibold underline" onClick={() => {
                            payerEdited.current = false;
                            setPhone(tumabodaPhone);
                            setPhoneError(false);
                          }}>Use delivery number for M-Pesa</button>
                        )}
                        {isValidKenyanPhone(savedPayer) && normalizePhone(savedPayer) !== normalizePhone(phone)
                          && normalizePhone(savedPayer) !== normalizePhone(tumabodaPhone) && (
                          <button type="button" className="block min-h-11 font-semibold underline" onClick={() => {
                            payerEdited.current = true;
                            setPhone(savedPayer);
                            setPhoneError(false);
                          }}>Use saved number ending {savedPayer.slice(-4)}</button>
                        )}
                      </div>
                    )}
                    {phoneError && (
                      <p id="mpesa-phone-error" role="alert" className="mt-1 text-xs font-medium text-destructive">
                        Enter your full Safaricom number here, starting with 07 or 01, then tap Pay again.
                      </p>
                    )}
                    {tumabodaPhone.trim() && phone.trim() === tumabodaPhone.trim() && (
                      <p className="mt-1 text-xs text-muted-foreground">Same as your delivery contact number — edit if you'd like to pay from a different line.</p>
                    )}
                  </div>

                  {/* Order summary */}
                  <div className="overflow-hidden rounded-2xl border border-forest/15 bg-card">
                    <div className="bg-forest px-5 py-3">
                      <h3 className="text-sm font-semibold text-cream">Order summary</h3>
                    </div>
                    <div className="p-5">
                    <ul className="space-y-2 text-sm">
                      {items.map((it) => (
                        <li key={it.id} className="flex justify-between gap-3">
                          <span className="text-foreground/90">
                            {it.productName}
                            {it.size && <span className="text-muted-foreground"> ({it.size})</span>}{" "}
                            <span className="text-muted-foreground">× {it.quantity}</span>
                          </span>
                          <span className="tabular-nums">{fmt(it.lineTotal)}</span>
                        </li>
                      ))}
                      {combos.map((g, groupIndex) => (
                        <li key={g.id} data-testid="summary-combo">
                          <div className="flex justify-between gap-3">
                            <span className="text-foreground/90">Combo {groupIndex + 1}: {g.name}</span>
                            {g.result && <span className="tabular-nums">{fmt(g.result.totalToPay)}</span>}
                          </div>
                          {g.result && g.result.saving > 0 && (
                            <div className="flex justify-between gap-3 text-xs font-semibold text-accent" data-testid="summary-combo-saving">
                              <span>You save</span>
                              <span className="tabular-nums">{fmt(g.result.saving)}</span>
                            </div>
                          )}
                          <details open={combos.length === 1}>
                            <summary className="cursor-pointer py-2 text-xs">View {g.lines.length} combo lines</summary>
                          <ul className="mt-0.5 space-y-0.5 pl-3 text-xs text-muted-foreground">
                            {g.lines.map((l) => (
                              <li key={l.id}>
                                {l.productName}
                                {l.collectionName ? ` (${cartPackName(l.collectionName, l.collectionQuantity ?? l.packQuantity, l.unit)})` : ""} × {l.quantity}
                              </li>
                            ))}
                          </ul>
                          </details>
                        </li>
                      ))}
                    </ul>

                    {combos.length > 0 && (
                      <p className="mt-4 rounded-lg bg-secondary p-3 text-sm">
                        {promoEligibleSubtotal > 0
                          ? <>Combos count toward the minimum spend. Promo codes apply to {fmt(promoEligibleSubtotal)} of separate products. Choose a promo code or reward coupons.</>
                          : "Combos already include their savings. Promo codes and reward coupons need a separate product."}
                      </p>
                    )}
                    {promoEligibleSubtotal > 0 && <>
                    {!isAuthenticated && !couponPass && <CheckoutCouponUnlock email={email} onUnlocked={handleUnlocked} />}

                    <div className="mt-4 border-t border-border pt-3">
                      {appliedPromo ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-accent/10 px-3 py-2 text-xs">
                          <span className="font-medium text-accent">
                            {appliedPromo.code} applied{autoApplied ? " automatically" : ""}
                          </span>
                          <button type="button" onClick={removePromoCode} className="text-muted-foreground hover:text-foreground">
                            Use a different code
                          </button>
                        </div>
                      ) : null}
                      {appliedPromo?.creditLine && (
                        <p className="mt-1 px-3 text-[11px] text-muted-foreground" data-testid="store-credit-line">{appliedPromo.creditLine}</p>
                      )}
                      {appliedPromo ? null : appliedRedemption ? (
                        <p className="rounded-lg bg-secondary/60 px-3 py-2 text-[11px] text-muted-foreground">
                          A promo code can't be combined with Reward Coupons — remove your selected coupons below to use one instead.
                        </p>
                      ) : (
                        <div className="flex gap-2">
                          <input
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value)}
                            placeholder="Promo code"
                            className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs uppercase focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-ring)]"
                          />
                          <button
                            type="button"
                            onClick={applyPromoCode}
                            disabled={promoChecking || redeemChecking || !promoCode.trim()}
                            className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary disabled:opacity-60"
                          >
                            {promoChecking ? "…" : "Apply"}
                          </button>
                        </div>
                      )}
                      {promoError && <SoftNote message={promoError} onDismiss={() => setPromoError(null)} />}
                      {couponPass && couponPass.codes.length > 0 && !appliedPromo && !appliedRedemption && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {couponPass.codes.map((c) => (
                            <button
                              key={c.code}
                              type="button"
                              disabled={promoChecking || redeemChecking} onClick={() => void tryApplyPromoCode(c.code)}
                              className="rounded-full border border-accent/50 bg-accent/10 px-3 py-1 text-[11px] font-semibold hover:bg-accent/20"
                            >
                              {c.code} · {c.type === "PERCENT" ? `${c.value}% off` : fmt(c.value)} — Apply
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {pointsBalance !== null && pointsBalance > 0 && (
                      <div className="mt-3 border-t border-border pt-3">
                        {appliedRedemption ? (
                          <div className="flex items-center justify-between gap-2 rounded-lg bg-accent/10 px-3 py-2 text-xs">
                            <span className="font-medium text-accent">
                              {quote?.used ?? appliedRedemption.points} Reward Coupons selected
                            </span>
                            <button type="button" onClick={removePointsRedemption} className="text-muted-foreground hover:text-foreground">
                              Remove
                            </button>
                          </div>
                        ) : appliedPromo ? (
                          <p className="rounded-lg bg-secondary/60 px-3 py-2 text-[11px] text-muted-foreground">
                            Reward Coupons can't be combined with a promo code — remove {appliedPromo.code} above to redeem coupons instead.
                          </p>
                        ) : (
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min={1}
                              max={pointsBalance}
                              value={redeemInput}
                              onChange={(e) => setRedeemInput(e.target.value)}
                              placeholder={`Redeem Reward Coupons (balance: ${pointsBalance})`}
                              className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[color:var(--brand-ring)]"
                            />
                            <button
                              type="button"
                              onClick={useMaxPoints}
                              disabled={promoChecking || redeemChecking || !pointsBalance}
                              title={`Redeem all ${pointsBalance} Reward Coupons`}
                              className="rounded-lg border border-border px-2.5 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-60"
                            >
                              Max
                            </button>
                            <button
                              type="button"
                              onClick={() => applyPointsRedemption()}
                              disabled={promoChecking || redeemChecking || !redeemInput.trim()}
                              className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary disabled:opacity-60"
                            >
                              {redeemChecking ? "…" : "Apply"}
                            </button>
                          </div>
                        )}
                        {!appliedRedemption && previewDiscount !== null && (
                          <p className="mt-1.5 text-[11px] font-medium text-accent">
                            ≈ {fmt(previewDiscount)} off{previewCapped ? " (capped at the maximum for this order)" : ""}
                          </p>
                        )}
                        {redeemError && <SoftNote message={redeemError} onDismiss={() => setRedeemError(null)} />}
                      </div>
                    )}

                    </>}
                    <dl className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
                      <Row label="Subtotal" value={fmt(cartTotal)} />
                      <Row label={shippingLabel} value={shippingValue} />
                      {appliedPromo && <Row label="Discount" value={`-${fmt(quote?.promo ?? appliedPromo.discount)}`} />}
                      {appliedRedemption && <Row label="Reward Coupons redeemed" value={`-${fmt(quote?.rewards ?? appliedRedemption.discount)}`} />}
                      <div className="flex justify-between border-t border-border pt-2.5 font-display text-base">
                        <dt>Pay now</dt>
                        <dd className="tabular-nums">{fmt(total)}</dd>
                      </div>
                    </dl>
                    </div>
                  </div>

                  {pricingError && <div role="alert" className="rounded-lg border p-3 text-sm">
                    {pricingError} <button type="button" className="underline" onClick={() => setRetryTotals(n => n + 1)}>Check again</button>
                    <Link to="/cart" className="ml-3 underline">Review cart</Link>
                  </div>}
                  {isValidKenyanPhone(phone) && <p className="text-center text-sm">M-Pesa prompt to {phone}
                    <button type="button" className="ml-2 underline" onClick={() => document.getElementById("mpesa-phone")?.focus()}>Change</button>
                  </p>}
                  <button
                    disabled={!readyToPay}
                    type="button"
                    onClick={() => {
                      if (!isValidKenyanPhone(phone)) {
                        // Pay stays tappable so this is seen: the box sits above the order summary,
                        // often off screen on a phone, and a greyed-out button explained nothing.
                        setPhoneError(true);
                        focusFirstError(["mpesa-phone"], { "mpesa-phone": "invalid" });
                        return;
                      }
                      startPayment();
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-base font-semibold text-white shadow-lg transition hover:opacity-90 disabled:opacity-60"
                    style={{ backgroundColor: BRAND }}
                  >
                    <Smartphone className="h-5 w-5" />
                    {readyToPay ? `Pay ${fmt(total)} with M-Pesa` : pricingError ? "Check total before paying" : "Checking total…"}
                  </button>

                  <p className="text-center text-[11px] text-muted-foreground">
                    By paying, you agree to our terms. Payment is secured by Safaricom M-Pesa.
                  </p>
                </>
              )}

              {payState === "sending" && (
                <CenteredState
                  icon={<Loader2 className="h-9 w-9 animate-spin" style={{ color: BRAND }} />}
                  title="Sending M-Pesa prompt…"
                  subtitle="Hang on while we contact Safaricom."
                />
              )}

              {payState === "waiting" && (
                <div className="flex flex-col items-center py-6 text-center">
                  <div
                    className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${BRAND}15` }}
                  >
                    <span
                      className="absolute inset-0 animate-ping rounded-full"
                      style={{ backgroundColor: `${BRAND}25` }}
                    />
                    <Smartphone className="relative h-11 w-11" style={{ color: BRAND }} />
                  </div>
                  <h2 className="mt-6 font-display text-2xl text-foreground">Check your phone, enter M-Pesa PIN</h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground">
                    Enter your M-Pesa PIN on{" "}
                    <span className="font-semibold text-foreground">{normalizePhone(phone)}</span> to complete the
                    payment of <span className="font-semibold text-foreground">{fmt(total)}</span>.
                  </p>
                  {orderRef && (
                    <p className="mt-4 text-xs text-muted-foreground">
                      Order reference: <span className="font-mono font-semibold text-foreground">{orderRef}</span>
                    </p>
                  )}
                  <div className="mt-6 inline-flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Waiting for confirmation…
                  </div>
                  {showResend && (
                    <button
                      type="button"
                      onClick={resendPrompt}
                      className="mt-5 text-sm font-semibold underline"
                      style={{ color: BRAND }}
                    >
                      Resend prompt
                    </button>
                  )}
                </div>
              )}

              {payState === "success" && (
                <CenteredState
                  icon={<CheckCircle2 className="h-12 w-12 text-emerald-600" />}
                  title="Payment received!"
                  subtitle="Redirecting to your confirmation…"
                />
              )}
              {payState === "success" && (
                <OutsideHoursNotice message={outsideHoursMessage} className="mx-auto mb-4 max-w-md" />
              )}

              {payState === "failed" && (
                <div className="flex flex-col items-center py-6 text-center">
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-destructive/10">
                    <XCircle className="h-10 w-10 text-destructive" />
                  </div>
                  <h2 className="mt-6 font-display text-2xl text-foreground">Payment failed</h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground">
                    {errorMsg ?? "Your M-Pesa payment was not completed."}
                  </p>
                  {errorRaw && (
                    <p className="mt-1 max-w-md text-xs text-muted-foreground/80">
                      M-Pesa said: &ldquo;{errorRaw}&rdquo;
                    </p>
                  )}
                  {orderId && !orderClosed && <label className="mt-4 text-sm">M-Pesa number for retry
                    <input type="tel" className={inputCls} value={phone} onChange={(e) => {
                      payerEdited.current = true;
                      setPhone(e.target.value);
                    }} />
                  </label>}
                  {orderRef && <PaymentFailedFeedback reference={orderRef} />}
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    {!orderClosed && <button
                      type="button"
                      disabled={reopening || !isValidKenyanPhone(phone)} onClick={startPayment}
                      className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white hover:opacity-90"
                      style={{ backgroundColor: BRAND }}
                    >
                      Try again
                    </button>}
                    <button
                      type="button"
                      disabled={reopening}
                      onClick={editCheckout}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground hover:bg-secondary"
                    >
                      <ArrowLeft className="h-4 w-4" /> {orderClosed ? "Get my cart back" : orderId ? "Cancel unpaid order and edit" : "Edit order details"}
                    </button>
                  </div>
                </div>
              )}

              {payState === "closedPaid" && (
                <div className="flex flex-col items-center py-6 text-center" role="alert">
                  <h2 className="mt-2 font-display text-2xl text-foreground">Payment received, order cancelled</h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground">{errorMsg}</p>
                  {orderRef && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Order reference: <span className="font-mono font-semibold text-foreground">{orderRef}</span>
                    </p>
                  )}
                  <p className="mt-3 max-w-md text-sm text-muted-foreground">Please do not pay again for this order.</p>
                  <Link to="/contact" className="mt-6 inline-flex items-center gap-2 rounded-full border border-border px-5 py-3 text-sm font-semibold">
                    Contact us
                  </Link>
                </div>
              )}

              {payState === "timeout" && (
                <div className="flex flex-col items-center py-6 text-center">
                  <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-secondary">
                    <Smartphone className="h-9 w-9 text-foreground/70" />
                  </div>
                  <h2 className="mt-6 font-display text-2xl text-foreground">Payment not received</h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground">
                    We didn't get a confirmation in time. Try again, or contact support if you were charged.
                  </p>
                  {orderRef && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Order reference: <span className="font-mono font-semibold text-foreground">{orderRef}</span>
                    </p>
                  )}
                  {orderId && <label className="mt-4 text-sm">M-Pesa number for retry
                    <input type="tel" className={inputCls} value={phone} onChange={(e) => {
                      payerEdited.current = true;
                      setPhone(e.target.value);
                    }} />
                  </label>}
                  {orderRef && <PaymentFailedFeedback reference={orderRef} />}
                  <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      disabled={reopening || !isValidKenyanPhone(phone)} onClick={startPayment}
                      className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90"
                      style={{ backgroundColor: BRAND }}
                    >
                      Try again
                    </button>
                    <button
                      type="button"
                      disabled={reopening}
                      onClick={editCheckout}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary"
                    >
                      <ArrowLeft className="h-4 w-4" /> {orderId ? "Cancel unpaid order and edit" : "Edit order details"}
                    </button>
                    <Link
                      to="/contact"
                      className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary"
                    >
                      Contact support
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function StepDot({
  active,
  done,
  label,
  shortLabel,
}: {
  active: boolean;
  done: boolean;
  label: string;
  shortLabel?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 ${
        active ? "text-foreground" : done ? "text-foreground/70" : "text-muted-foreground"
      }`}
    >
      <span
        className={`inline-block h-2 w-2 rounded-full ${active || done ? "" : "bg-border"}`}
        style={active || done ? { backgroundColor: BRAND } : undefined}
      />
      <span className={`whitespace-nowrap ${active ? "font-semibold" : ""}`}>
        {shortLabel ? (
          <>
            <span className="sm:hidden">{shortLabel}</span>
            <span className="hidden sm:inline">{label}</span>
          </>
        ) : (
          label
        )}
      </span>
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

function CenteredState({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex flex-col items-center py-10 text-center">
      {icon}
      <h2 className="mt-5 font-display text-2xl text-foreground">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}

/** GPS can be wrong (indoors, VPN, stale cache) — asks the customer to explicitly confirm the
 *  reverse-geocoded fix before it's trusted as the delivery point, instead of silently seeding it in. */
function GpsConfirmPrompt({
  description,
  onConfirm,
  onReject,
}: {
  description: string;
  onConfirm: () => void;
  onReject: () => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-secondary/30 p-3 text-sm">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">We think you're near</p>
      <p className="mt-0.5 font-medium text-foreground">{description}</p>
      <p className="mt-1 text-xs text-muted-foreground">Is this right?</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={onConfirm}
          className="flex-1 rounded-full px-4 py-2 text-xs font-semibold text-white"
          style={{ backgroundColor: BRAND }}
        >
          Yes, deliver here
        </button>
        <button
          type="button"
          onClick={onReject}
          className="flex-1 rounded-full border border-border px-4 py-2 text-xs font-semibold text-foreground hover:border-foreground/40"
        >
          No, let me search
        </button>
      </div>
    </div>
  );
}

function FulfillmentCard({
  active,
  onClick,
  icon,
  title,
  desc,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  desc: string;
  badge?: string;
}) {
  // A div, not a button — the whole-card-is-clickable pattern read as confusing (per the
  // client's explicit feedback); a dedicated "Select" button at the bottom is the one thing
  // that actually selects this option.
  return (
    <div
      className={`flex h-full flex-col items-start gap-2 rounded-2xl border p-4 text-left transition ${
        active ? "border-transparent bg-secondary shadow-sm ring-2" : "border-border bg-card"
      }`}
      style={active ? ({ ["--tw-ring-color" as string]: BRAND, color: "inherit" } as React.CSSProperties) : undefined}
    >
      <div className="flex w-full items-start justify-between gap-2">
        <span
          className="inline-flex h-9 w-9 items-center justify-center rounded-full"
          style={{
            backgroundColor: active ? BRAND : "transparent",
            color: active ? "#fff" : undefined,
            border: active ? "none" : "1px solid var(--border)",
          }}
        >
          {icon}
        </span>
        {badge && (
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
            style={{ backgroundColor: `${BRAND}1a`, color: BRAND }}
          >
            {badge}
          </span>
        )}
      </div>
      <span className="font-semibold text-foreground">{title}</span>
      <span className="text-xs text-muted-foreground leading-snug">{desc}</span>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`mt-auto min-h-[44px] w-auto self-start rounded-full px-5 py-2.5 text-xs font-semibold transition ${
          active ? "text-white" : "bg-accent text-accent-foreground hover:bg-accent/90"
        }`}
        style={active ? { backgroundColor: BRAND } : undefined}
      >
        {active ? "Selected ✓" : title === "Pick Up at Our Shop" ? "Collect at shop" : "Deliver to me"}
      </button>
    </div>
  );
}

export default CheckoutModal;
