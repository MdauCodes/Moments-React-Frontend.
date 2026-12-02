// Pure helpers for the restaurant portal (handover doc 15 §16-§18). No React, no network, no "@/"
// imports, so `npm test` (node --test) can load this file directly. Every rule here is only for
// showing things; the store backend checks every permission and every value again.

export type RestaurantRole = "OWNER" | "APPROVER" | "BUYER";
export type ApprovalRule = "ALL" | "ANY";

export interface PortalMember {
  id: string;
  userId?: string | null;
  name: string;
  email: string;
  phone?: string | null;
  role: RestaurantRole;
  active: boolean;
  joinedAt?: string | null;
  rank?: string | null;
  /** Added but not confirmed by email yet. */
  pending?: boolean;
}

export interface PortalInvite {
  id: string;
  email: string;
  fullName?: string | null;
  role: RestaurantRole;
  status: string;
  expiresAt?: string | null;
  createdAt?: string | null;
  invitedBy?: string | null;
}

/** One row on the Team page or in the setup lists: a member who confirmed, or someone not confirmed yet. */
export interface TeamPerson {
  key: string;
  memberId: string | null;
  /** Set only for an invite not taken up yet (so the owner can withdraw it). */
  inviteId: string | null;
  name: string;
  email: string;
  phone: string | null;
  rank: string | null;
  role: RestaurantRole;
  joined: boolean;
}

export interface TeamSplit {
  owners: TeamPerson[];
  approvers: TeamPerson[];
  preparers: TeamPerson[];
}

/** Who may approve a PO (doc 15 section 25.3): the owner and the nominated approvers. */
export const isHeadRole = (role: RestaurantRole | null | undefined): boolean =>
  role === "OWNER" || role === "APPROVER";

/**
 * The people of a restaurant in three groups: the owner, the nominated approvers and the preparers.
 * Each group lists confirmed people first, then people added but not confirmed yet (a pending member
 * or an open invite whose email is not already listed).
 */
export function splitTeam(members: PortalMember[], invites: PortalInvite[]): TeamSplit {
  const shown = members.filter((m) => m.active || m.pending);
  const seen = new Set(shown.map((m) => m.email.toLowerCase()));
  const fromMember = (m: PortalMember): TeamPerson => ({
    key: `m-${m.id}`,
    memberId: m.id,
    inviteId: null,
    name: m.name,
    email: m.email,
    phone: m.phone || null,
    rank: m.rank || null,
    role: m.role,
    joined: m.active && !m.pending,
  });
  const fromInvite = (i: PortalInvite): TeamPerson => ({
    key: `i-${i.id}`,
    memberId: null,
    inviteId: i.id,
    name: i.fullName || i.email,
    email: i.email,
    phone: null,
    rank: null,
    role: i.role,
    joined: false,
  });
  const open = invites.filter((i) => i.status === "PENDING" && !seen.has(i.email.toLowerCase()));
  const everyone = [...shown.map(fromMember), ...open.map(fromInvite)];
  const group = (role: RestaurantRole) =>
    everyone.filter((p) => p.role === role).sort((a, b) => Number(b.joined) - Number(a.joined));
  return { owners: group("OWNER"), approvers: group("APPROVER"), preparers: group("BUYER") };
}

/** "David and Grace", "David, Grace and Peter". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export const firstName = (fullName: string): string => fullName.trim().split(/\s+/)[0] ?? fullName;

/** The words on the PO and in the portal: BUYER is a "Preparer", APPROVER a "Nominated approver". */
export function roleLabel(role: RestaurantRole | null | undefined): string {
  if (role === "OWNER") return "Owner";
  if (role === "APPROVER") return "Nominated approver";
  return "Preparer";
}

/** Two or three letters for the header badge: the restaurant code if it has one, else initials. */
export function badgeLetters(name: string, code?: string | null): string {
  if (code && /^[A-Za-z]{2,4}\d?$/.test(code)) return code.toUpperCase().slice(0, 3);
  const words = name
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "R";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export const DEFAULT_BRAND = "#1D4F5A";

/** The restaurant's colour when it is a plain #RRGGBB, else the portal's default teal. */
export function brandColor(value: string | null | undefined): string {
  return value && /^#[0-9A-Fa-f]{6}$/.test(value) ? value.toUpperCase() : DEFAULT_BRAND;
}

/** White or near-black text, whichever reads better on the given #RRGGBB background. */
export function textOn(hex: string): string {
  const c = brandColor(hex).slice(1);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [0, 2, 4].map((i) => lin(parseInt(c.slice(i, i + 2), 16)));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const contrastWhite = 1.05 / (lum + 0.05);
  const contrastDark = (lum + 0.05) / 0.0614; // #17241C
  return contrastWhite >= contrastDark ? "#FFFFFF" : "#17241C";
}

const kesWhole = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const kesCents = new Intl.NumberFormat("en-KE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "KES 1,190", or "KES 41,449.60" when there are cents. */
export function kes(amount: number | string | null | undefined): string {
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (n == null || !Number.isFinite(n)) return "KES —";
  const whole = Math.round(n * 100) % 100 === 0;
  return `KES ${(whole ? kesWhole : kesCents).format(n)}`;
}

const NAIROBI = "Africa/Nairobi";

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: NAIROBI });
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: NAIROBI });
  const time = d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: NAIROBI,
  });
  return `${day}, ${time}`;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isEmail = (v: string): boolean => EMAIL_RE.test(v.trim());

/** 6 digits, spaces allowed ("731 506"). Returns the digits or null. */
export function cleanCode(v: string): string | null {
  const digits = v.replace(/\s+/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

/**
 * Does the store's refusal of a code-only confirm say it needs the person's name? A new person with
 * no name on the invite gets "Enter your first name." (the code was right and nothing was saved).
 */
export function joinNeedsNames(message: string): boolean {
  const m = message.toLowerCase();
  return m.includes("first name") || m.includes("last name");
}

/** Only ever go back to a restaurant page; anything else becomes the portal's home. */
export function safeNext(next: string | null | undefined): string {
  return next && /^\/restaurant(\/|\?|$)/.test(next) ? next : "/restaurant";
}

/** Seconds a person waits before asking for another sign-in code. */
export const RESEND_SECONDS = 60;

/** Seconds left before "Send a new code" works again, from when the last one was sent. */
export function resendWait(sentAt: number | null, now: number): number {
  if (sentAt == null) return 0;
  return Math.max(0, Math.ceil(RESEND_SECONDS - (now - sentAt) / 1000));
}

/** Plain words for a failed sign-in code. */
export function signInCodeMessage(status: number, message: string): string {
  // The store's own words always win (wrong code, too many wrong codes, sign-in limits).
  if (message) return message;
  if (status === 429) return "Too many tries. Wait a minute, then ask for a new code.";
  return "That code didn't work. Check it and try again, or ask for a new one.";
}

export type Tone = "good" | "bad" | "wait" | "muted" | "info";

/**
 * A quote request as the restaurant sees it (doc 15 section 25.6). Moments' working steps (prepared,
 * checked, sent back for edits) all read "With Moments"; SENT means the quote is waiting for the restaurant.
 */
export function priceRequestStatus(
  status: string,
  publishedVersion?: string | null,
  returnKind?: string | null,
): { label: string; tone: Tone } {
  switch (status) {
    case "SENT":
      return { label: "Ready for you", tone: "wait" };
    case "PUBLISHED":
      return {
        label: publishedVersion ? `Accepted · in ${publishedVersion}` : "Accepted",
        tone: "good",
      };
    case "DECLINED":
      return { label: "Declined", tone: "bad" };
    default:
      return {
        label: returnKind === "REVISION" ? "Revision asked" : "With Moments",
        tone: returnKind === "REVISION" ? "info" : "wait",
      };
  }
}

/** One plain sentence for what happens next with a quote request. */
export function quoteStageText(status: string, returnKind?: string | null): string {
  switch (status) {
    case "SENT":
      return "Moments has sent you a quote. Download it, then accept it or ask for a revision.";
    case "PUBLISHED":
      return "You accepted this quote. These are your prices now.";
    case "DECLINED":
      return "Moments couldn't price this request.";
    default:
      return returnKind === "REVISION"
        ? "You asked for a revision. Moments is changing the quote and will send it again."
        : "Moments is preparing your quote. There's nothing to do now.";
  }
}

export const REVISION_HINT = "This quote is not favourable, kindly revise it.";

export interface CatalogueLineLike {
  productId: string;
  productName: string;
  category?: string | null;
}

/** Lines grouped by category in the order they came (the store sorts by category, then name). */
export function groupByCategory<T extends CatalogueLineLike>(
  lines: T[],
): { category: string; lines: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const line of lines) {
    const key = line.category?.trim() || "Other";
    const list = groups.get(key);
    if (list) list.push(line);
    else groups.set(key, [line]);
  }
  return [...groups.entries()].map(([category, ls]) => ({ category, lines: ls }));
}

export function filterLines<T extends CatalogueLineLike>(lines: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return lines;
  return lines.filter(
    (l) => l.productName.toLowerCase().includes(q) || (l.category ?? "").toLowerCase().includes(q),
  );
}

export interface ChangeLineLike {
  productName: string;
  oldPrice?: number | string | null;
  newPrice?: number | string | null;
  removed: boolean;
}

/** "From 1 Dec: Kraft box 1000 ml goes to KES 1,190." */
export function describeChange(effectiveFrom: string, c: ChangeLineLike): string {
  const day = shortDate(effectiveFrom);
  if (c.removed) return `From ${day}: ${c.productName} leaves your catalogue.`;
  if (c.oldPrice == null) return `From ${day}: ${c.productName} joins at ${kes(c.newPrice)}.`;
  return `From ${day}: ${c.productName} goes from ${kes(c.oldPrice)} to ${kes(c.newPrice)}.`;
}

/**
 * The setup's closing sentence, said to the owner: who was invited, and how a PO is approved.
 */
export function setupDoneSentence(approvers: TeamPerson[], preparers: TeamPerson[]): string {
  const a = approvers.map((p) => firstName(p.name));
  const pr = preparers.map((p) => firstName(p.name));
  const parts: string[] = [];
  if (pr.length) parts.push(`${joinNames(pr)} (${pr.length > 1 ? "preparers" : "preparer"})`);
  if (a.length)
    parts.push(`${joinNames(a)} (${a.length > 1 ? "nominated approvers" : "nominated approver"})`);
  const first = parts.length
    ? `${joinNames(parts)} ${pr.length + a.length > 1 ? "have" : "has"} been emailed to confirm. `
    : "";
  const who = a.length ? `you or ${joinNames(a)}` : "you";
  return `${first}A preparer makes each PO; ${who} approve${a.length ? "" : "s"} it, then it goes to Moments.`;
}

// ---- purchase orders (doc 15 §20-§21) ----

/**
 * What a PO's stage says to the restaurant (doc 15 §23.7 and §25.5: the owner or an approver approves, then it is paid or goes
 * on credit, then Moments sees it). `revision` > 1 at AWAITING_SIGNED_COPY means Moments changed the
 * PO and it needs approving again.
 */
export function poStageText(stage: string, revision?: number): { label: string; tone: Tone } {
  switch (stage) {
    case "AWAITING_SIGNED_COPY":
      if (revision && revision > 1)
        return { label: `Version ${revision} to approve`, tone: "wait" };
      return { label: "Waiting for approval", tone: "wait" };
    case "AWAITING_CALLBACK":
      return { label: "Moments will call the owner to confirm", tone: "info" };
    case "AWAITING_PAYMENT":
      return { label: "Approved · waiting for payment", tone: "wait" };
    case "CONFIRMING_PAYMENT":
      return { label: "Bank transfer · Moments is confirming", tone: "info" };
    case "AWAITING_TOP_UP":
      return { label: "Moments changed the total · top up", tone: "wait" };
    case "CHECKING_SIGNED_COPY":
      return { label: "With Moments · checking the signed copy", tone: "info" };
    case "SENT_BACK":
      return { label: "Sent back: approve it again", tone: "bad" };
    case "HELD":
      return { label: "Held for Moments' approval", tone: "wait" };
    case "WITH_MOMENTS":
      return { label: "With Moments", tone: "info" };
    case "BEING_PREPARED":
      return { label: "Being prepared at Moments", tone: "info" };
    case "AWAITING_FINAL_SIGNATURE":
      return { label: "Waiting for Moments' final signature", tone: "info" };
    case "READY_FOR_PICKUP":
      return { label: "Ready for pickup", tone: "good" };
    case "ON_ITS_WAY":
      return { label: "On its way", tone: "good" };
    case "DELIVERED":
      return { label: "Delivered", tone: "good" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "muted" };
    default:
      return { label: "In progress", tone: "muted" };
  }
}

export interface StageNote {
  text: string;
  linkTo?: string;
  linkLabel?: string;
}

/**
 * One or two plain sentences for every PO stage: what is going on, why, and what to do next (owner,
 * 17 Nov: every message says all three, briefly). Shown under the stage label on the PO screen.
 */
export function poStageExplain(
  stage: string,
  opts: { revision?: number; paymentMethod?: string | null; bankReference?: string | null } = {},
): StageNote {
  const credit = opts.paymentMethod === "CREDIT";
  switch (stage) {
    case "AWAITING_SIGNED_COPY":
      if (opts.revision && opts.revision > 1) {
        return {
          text: `Moments changed this PO, so it needs signing again. Download version ${opts.revision}, have it signed, or approve it on screen.`,
        };
      }
      return {
        text: `Waiting for the owner or a nominated approver. Print it, sign it (Prepared by, Approved by) and upload a clear scan or photo, or let the owner or an approver press Approve here. Moments doesn't see a PO until it is approved. Once it is, ${credit ? "it goes on your credit account and to Moments." : "you pay and it goes to Moments."}`,
      };
    case "AWAITING_CALLBACK":
      return {
        text: "It was approved on screen. Moments will call the owner to confirm, and then it goes on. There's nothing to do now.",
      };
    case "AWAITING_PAYMENT":
      return {
        text: "It has been approved. It goes to Moments once it's paid, so pay below by M-Pesa or bank transfer.",
      };
    case "CONFIRMING_PAYMENT":
      return {
        text: `You told us the bank transfer was sent${opts.bankReference ? ` (reference ${opts.bankReference})` : ""}. Moments is checking the money has arrived, and then the PO goes on. There's nothing to do now.`,
      };
    case "AWAITING_TOP_UP":
      return {
        text: "Moments changed this PO and the total went up. Pay the difference below so it can go on.",
      };
    case "HELD":
      return {
        text: "This credit order waits for Moments to approve it, because your account has an overdue bill or the order no longer fits your available credit. Pay what's due, or talk to Moments.",
        linkTo: "/restaurant/statement",
        linkLabel: "Open the Statement",
      };
    case "CHECKING_SIGNED_COPY":
      return {
        text: "Moments has your PO and is checking the signed copy. There's nothing to do now; if it needs a new copy, you'll be told why.",
      };
    case "SENT_BACK":
      return {
        text: "Moments sent the approval back (the reason is below). The owner or a nominated approver can approve it again on screen, or upload a signed copy, so the PO can go on.",
      };
    case "WITH_MOMENTS":
      return {
        text: "Moments has accepted your PO and will start preparing it. There's nothing to do now.",
      };
    case "BEING_PREPARED":
      return {
        text: "Moments is preparing your order. There's nothing to do now; you'll get an alert when it's ready or on its way.",
      };
    case "AWAITING_FINAL_SIGNATURE":
      return {
        text: "Your order is prepared. Moments' Director or Operations manager signs the PO next, and then it's ready or sent out.",
      };
    case "READY_FOR_PICKUP":
      return {
        text: "Your order is ready. Collect it from Moments' shop on Ukwala Road, Nairobi CBD, and give the PO number.",
      };
    case "ON_ITS_WAY":
      return { text: "Your order is on its way. Make sure someone is there to receive it." };
    case "DELIVERED":
      return {
        text: "Your order was delivered. If anything is wrong with it, tell your contact at Moments.",
      };
    case "CANCELLED":
      return {
        text: "This PO was cancelled. Anything you paid stays with Moments as your balance unless Moments refunded it.",
        linkTo: "/restaurant/statement",
        linkLabel: "See your balance",
      };
    default:
      return {
        text: "This PO is moving on at Moments. You'll be told if anything is needed from you.",
      };
  }
}

/** Stages that are finished: they leave "Orders in progress". */
export const isPoClosed = (stage: string): boolean =>
  stage === "DELIVERED" || stage === "CANCELLED";

/** A signed copy may be uploaded only at these stages (the store checks too). */
export const canUploadAt = (stage: string): boolean =>
  stage === "AWAITING_SIGNED_COPY" || stage === "SENT_BACK";

/**
 * After an on-screen approval a scan may still be added, but only while that on-screen copy is
 * UPLOADED (Moments has not accepted it yet). The store answers 409 after that.
 */
export const hasWaitingOnScreenCopy = (po: {
  signedCopies?: { side: string; method?: string | null; status: string }[];
}): boolean =>
  (po.signedCopies ?? []).some(
    (s) => s.side === "RESTAURANT" && s.method === "ON_SCREEN" && s.status === "UPLOADED",
  );

export const SIGNED_COPY_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const SIGNED_COPY_MAX_FILES = 10;
export const SIGNED_COPY_MAX_BYTES = 10 * 1024 * 1024;
/** The store takes up to 30 MB in one upload (§21.1). */
export const SIGNED_COPY_MAX_TOTAL = 30 * 1024 * 1024;

export interface FileLike {
  name: string;
  type: string;
  size: number;
}

/** The first problem with the files picked for a signed copy, or null when they can go. */
export function signedCopyProblem(files: FileLike[]): string | null {
  if (files.length === 0) return "Add the scan or photos of the signed PO.";
  if (files.length > SIGNED_COPY_MAX_FILES) {
    return `Up to ${SIGNED_COPY_MAX_FILES} files at a time. Put several pages in one PDF if you can.`;
  }
  const lowerName = (f: FileLike) => f.name.toLowerCase();
  for (const f of files) {
    const okType = SIGNED_COPY_TYPES.includes(f.type) || /\.(pdf|jpe?g|png)$/.test(lowerName(f));
    if (!okType) return `${f.name} isn't a PDF, JPG or PNG.`;
    if (f.size > SIGNED_COPY_MAX_BYTES) return `${f.name} is over 10 MB. Scan at a lower quality.`;
    if (f.size === 0) return `${f.name} is empty.`;
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > SIGNED_COPY_MAX_TOTAL) {
    return "Together the files are over 30 MB. Scan at a lower quality or send fewer pages.";
  }
  return null;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Prepared-by / approved-by stamp as the store sends it on a PO. */
export interface StampLike {
  name: string;
  at?: string | null;
  method?: string | null;
  methodText?: string | null;
}

/** "Prepared by Grace Wanjiru · 12 Nov, 09:14". */
export function preparedLine(
  s: StampLike | null | undefined,
  fallbackName?: string,
  fallbackAt?: string | null,
): string {
  const name = s?.name || fallbackName;
  if (!name) return "";
  const when = dateTime(s?.at ?? fallbackAt);
  return `Prepared by ${name}${when ? ` · ${when}` : ""}`;
}

/** "Approved by David Kimani · 12 Nov, 10:02 (signed on paper)"; empty until approved. */
export function approvedLine(s: StampLike | null | undefined): string {
  if (!s?.name) return "";
  const when = dateTime(s.at);
  const how =
    s.methodText ||
    (s.method === "ON_SCREEN"
      ? "approved on screen"
      : s.method === "SCAN"
        ? "signed on paper"
        : "");
  return `Approved by ${s.name}${when ? ` · ${when}` : ""}${how ? ` (${how})` : ""}`;
}

/** May this person press Approve on screen now? The store's answer wins; else the role and stage. */
export function canApproveOnScreen(
  po: { canApprove?: boolean; stage: string },
  role: RestaurantRole | null | undefined,
): boolean {
  if (po.canApprove !== undefined) return po.canApprove;
  return isHeadRole(role) && (po.stage === "AWAITING_SIGNED_COPY" || po.stage === "SENT_BACK");
}

// ---- placing a PO from the catalogue (doc 15 §21: POST /checkout with restaurantOrder CATALOGUE) ----

export interface OrderLineLike {
  productId: string;
  productName: string;
  unit?: string | null;
  price: number | string;
}

export interface OrderSummaryLine {
  productId: string;
  productName: string;
  unit: string;
  qty: number;
  price: number;
  amount: number;
}

/** The PO's lines and total as the restaurant will see them; the store prices it again itself. */
export function orderSummary(
  lines: OrderLineLike[],
  quantities: Record<string, number>,
): { lines: OrderSummaryLine[]; total: number; count: number } {
  const out: OrderSummaryLine[] = [];
  for (const l of lines) {
    const qty = Math.floor(quantities[l.productId] ?? 0);
    if (qty <= 0) continue;
    const price = Number(l.price);
    out.push({
      productId: l.productId,
      productName: l.productName,
      unit: l.unit ?? "",
      qty,
      price,
      amount: Math.round(price * qty * 100) / 100,
    });
  }
  const total = Math.round(out.reduce((s, l) => s + l.amount, 0) * 100) / 100;
  return { lines: out, total, count: out.reduce((s, l) => s + l.qty, 0) };
}

/** Keeps a typed quantity sensible: whole, 0 to 9,999. */
export function clampQty(value: number | string): number {
  const n = typeof value === "string" ? parseInt(value, 10) : value;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(9999, Math.floor(n));
}

export interface DeliveryDraft {
  method: "DELIVERY" | "PICKUP";
  address: string;
  county: string;
  receiver: string;
  phone: string;
}

/** The first problem with the order's delivery details (the store checks again), or null. */
export function deliveryProblem(d: DeliveryDraft): string | null {
  if (!d.phone.trim() || d.phone.replace(/\D/g, "").length < 9) {
    return "Enter a phone number Moments can call about this order.";
  }
  if (d.method === "PICKUP") return null;
  if (!d.address.trim()) return "Enter where Moments should deliver.";
  if (d.receiver.trim().split(/\s+/).length < 2) {
    return "Enter the full name (first and last) of whoever receives the order.";
  }
  return null;
}

// ---- credit (doc 15 §19) ----

/** How much of the limit is used, 0-100, for the bar. */
export function creditUsedPct(owed: number, limit: number | null | undefined): number {
  if (!limit || limit <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((owed / limit) * 100)));
}

export function paymentMethodText(method: string): string {
  switch (method) {
    case "MPESA_PROMPT":
      return "M-Pesa (from the portal)";
    case "MPESA_RECEIPT":
      return "M-Pesa";
    case "BANK":
      return "Bank";
    case "CHEQUE":
      return "Cheque";
    case "CASH":
      return "Cash";
    default:
      return method;
  }
}

export function paymentStatusText(status: string): { label: string; tone: Tone } {
  switch (status) {
    case "CONFIRMED":
      return { label: "Received", tone: "good" };
    case "REJECTED":
      return { label: "Not accepted", tone: "bad" };
    case "FAILED":
      return { label: "Didn't go through", tone: "bad" };
    default:
      return { label: "Moments is confirming it", tone: "wait" };
  }
}

/** When a credit charge is due, in plain words. */
export function chargeDueText(c: {
  deliveredAt?: string | null;
  dueOn?: string | null;
  overdue: boolean;
}): {
  label: string;
  tone: Tone;
} {
  if (!c.deliveredAt) return { label: "Not due until delivered", tone: "muted" };
  if (c.overdue) return { label: `Overdue since ${shortDate(c.dueOn)}`, tone: "bad" };
  return { label: `Due ${shortDate(c.dueOn)}`, tone: "wait" };
}

/** The amount the M-Pesa prompt will ask for: whole shillings, rounded up, as the store does. */
export function promptAmount(amount: number): number {
  return Math.ceil(Math.round(amount * 100) / 100);
}

/** The first problem with a "Pay by M-Pesa" entry, in the store's words, or null. */
export function payProblem(amount: number, owed: number, phone: string): string | null {
  if (owed <= 0) return "Your restaurant owes nothing right now.";
  if (!Number.isFinite(amount) || amount < 1 || amount > promptAmount(owed)) {
    return `Pay between KES 1 and what your restaurant owes, ${kes(promptAmount(owed))}.`;
  }
  if (phone.replace(/\D/g, "").length < 9)
    return "Enter the M-Pesa phone number to send the prompt to.";
  return null;
}

// ---- what the store says this person may do on a PO (doc 15 §23.10) ----

export interface ActionLike {
  key: string;
  allowed: boolean;
  text?: string | null;
}

/** The store's entry for one action, if it sent one. */
export function findAction<T extends ActionLike>(
  actions: T[] | null | undefined,
  key: string,
): T | undefined {
  return (actions ?? []).find((a) => a.key === key);
}

/**
 * May this person do it now? The store's answer when it sent one; otherwise the older fields
 * (`fallback`), so a store without `actions[]` still works. The store checks again either way.
 */
export function actionAllowed(
  actions: ActionLike[] | null | undefined,
  key: string,
  fallback: boolean,
): boolean {
  const a = findAction(actions, key);
  return a ? a.allowed : fallback;
}

/** The store's words for a limit the restaurant meets: a refused action with text to show. */
export function actionLimitText(
  actions: ActionLike[] | null | undefined,
  key: string,
): string | null {
  const a = findAction(actions, key);
  return a && !a.allowed && a.text ? a.text : null;
}

/** How a PO reaches the restaurant, in the order screen's own words (the store sends the enum). */
export function deliveryMethodText(method: string | null | undefined): string {
  switch ((method ?? "").toUpperCase()) {
    case "":
      return "—";
    case "PICKUP":
      return "We collect";
    case "MANUAL_DELIVERY":
      return "Moments delivers";
    case "TUMABODA_DELIVERY":
      return "TumaBoda";
    default:
      return method ?? "—";
  }
}

/**
 * A restaurant's signed copy before Moments can see the PO (§23.7: Moments sees it only once it is
 * paid or on credit) is the restaurant's own approval, not something Moments is checking.
 */
export function signedCopyLabel(status: string, stage: string): { label: string; tone: Tone } {
  if (status === "ACCEPTED") return { label: "Accepted", tone: "good" };
  if (status === "SENT_BACK") return { label: "Sent back", tone: "bad" };
  if (stage === "AWAITING_PAYMENT" || stage === "CONFIRMING_PAYMENT") {
    return { label: "Approved", tone: "good" };
  }
  return { label: "Moments is checking", tone: "info" };
}

// ---- paying a PO (doc 15 §23) ----

/** The VAT inside a VAT-inclusive amount at 16%, rounded to the cent. */
export function vatShare(gross: number): number {
  return Math.round(((gross * 16) / 116) * 100) / 100;
}

export interface PoMoneyLike {
  total: number;
  paidAmount: number;
  amountDue: number;
}

/** Paid / Not paid / On credit, for every PO at every stage. */
export function poPaymentBadge(
  paymentMethod: string | null | undefined,
  money: PoMoneyLike | null | undefined,
  stage: string,
): { label: string; tone: Tone } {
  if (stage === "CANCELLED") return { label: "Cancelled", tone: "muted" };
  if (paymentMethod === "CREDIT") return { label: "On credit", tone: "info" };
  if (!money) return { label: "Not paid yet", tone: "muted" };
  if (money.amountDue <= 0 && money.paidAmount >= money.total)
    return { label: "Paid", tone: "good" };
  if (stage === "CONFIRMING_PAYMENT")
    return { label: "Bank transfer being confirmed", tone: "wait" };
  if (money.paidAmount > 0)
    return { label: `Partly paid · ${kes(money.amountDue)} to pay`, tone: "wait" };
  return { label: "Not paid yet", tone: stage === "AWAITING_PAYMENT" ? "wait" : "muted" };
}

/** A line of "Moments owes you" history, in plain words. */
export function balanceMovementText(kind: string): string {
  switch (kind) {
    case "KEPT_FROM_CANCEL":
      return "Kept from a cancelled order";
    case "KEPT_FROM_CHANGE":
      return "Kept when Moments lowered an order";
    case "APPLIED_TO_PO":
      return "Used towards an order";
    case "RETURNED_UNUSED":
      return "Returned from an order not used";
    case "REFUNDED":
      return "Refunded to you";
    case "SET_AGAINST_CREDIT":
      return "Set against what you owe on credit";
    default:
      return kind;
  }
}

/**
 * Does this order belong in "Needs you" for this person? The store's needsMe already says who may act:
 * owners and nominated approvers approve, and the preparer who placed it can upload the signed copy, so
 * it stays in their list too (labelled "Upload the signed copy", never "Approve it", in OrderList).
 */
export function needsYouRow(
  r: { needsMe: boolean; awaitingPayment?: boolean; stage: string },
  // Kept for callers; the role only changes the row's label, not whether it is listed.
  _role?: RestaurantRole | null,
): boolean {
  return r.needsMe || !!r.awaitingPayment;
}
