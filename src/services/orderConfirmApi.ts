// "Confirm your order" links: staff create one, the customer opens it and says yes or what is wrong.
// Contract: docs/handover/27, S5. Field names follow the store's ConfirmLinkDtos.
import { apiFetch } from "@/config/api";
import { adminFetch } from "@/services/adminApi";
import type { CreateOrderItem } from "@/services/commerceApi";

export type ConfirmStatus = "PENDING" | "CONFIRMED" | "CHANGES" | "USED" | "EXPIRED";

export interface ConfirmLine {
  imageUrl: string | null;
  name: string;
  size: string | null;
  pack: string | null;
  pieces: number | null;
  /** Null means the store did not say: never shown as 0. */
  price: number | null;
  lineTotal: number | null;
}

export interface ConfirmView {
  firstName: string | null;
  lines: ConfirmLine[];
  deliveryFee: number | null;
  total: number | null;
  status: ConfirmStatus;
}

export interface ConfirmLinkCreated {
  id: string;
  url: string;
  expiresAt: string | null;
}

export interface ConfirmLinkState {
  status: ConfirmStatus;
  note: string | null;
}

export class ConfirmError extends Error {
  constructor(public status: number) {
    super(`confirm request failed: ${status}`);
  }
}

const num = (v: unknown): number | null =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

function statusOf(v: unknown): ConfirmStatus {
  const s = String(v ?? "").toUpperCase();
  if (s === "CONFIRMED" || s === "CHANGES" || s === "USED" || s === "EXPIRED") return s;
  return "PENDING";
}

export function readConfirmView(raw: any): ConfirmView {
  return {
    firstName: text(raw?.firstName),
    lines: (raw?.lines ?? []).map((l: any) => ({
      imageUrl: text(l.picture),
      name: String(l.name ?? "Item"),
      size: text(l.size),
      pack: text(l.pack),
      pieces: num(l.pieces),
      price: num(l.price),
      lineTotal: num(l.lineTotal),
    })),
    deliveryFee: num(raw?.delivery),
    total: num(raw?.total),
    status: statusOf(raw?.status),
  };
}

const path = (token: string) => `/api/v1/public/order-confirm/${encodeURIComponent(token)}`;

/** Reading changes nothing: message previews open links too. */
export async function getConfirmView(token: string): Promise<ConfirmView> {
  const res = await apiFetch(path(token), { cache: "no-store", referrerPolicy: "no-referrer" });
  if (!res.ok) throw new ConfirmError(res.status);
  return readConfirmView(await res.json());
}

export async function answerConfirm(
  token: string,
  answer: "CONFIRMED" | "CHANGES",
  note?: string,
): Promise<void> {
  const res = await apiFetch(`${path(token)}/answer`, {
    method: "POST",
    referrerPolicy: "no-referrer",
    json: { answer, ...(note ? { note: note.slice(0, 500) } : {}) },
  });
  if (!res.ok) throw new ConfirmError(res.status);
}

export async function createConfirmLink(body: {
  customerName: string;
  phone: string;
  items: CreateOrderItem[];
  deliveryFeeKes?: number;
}): Promise<ConfirmLinkCreated> {
  const res = await adminFetch("/api/v1/admin/order-confirm-links", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.message ?? "Could not create the confirmation link.");
  }
  const data = await res.json();
  return { id: String(data.id), url: String(data.url), expiresAt: text(data.expiresAt) };
}

export async function getConfirmLink(id: string): Promise<ConfirmLinkState> {
  const res = await adminFetch(`/api/v1/admin/order-confirm-links/${encodeURIComponent(id)}`);
  if (!res.ok) throw new ConfirmError(res.status);
  const data = await res.json();
  const status = statusOf(data.status);
  return {
    // The store has no "expired" status: an unanswered link past its time can no longer be answered.
    status: status === "PENDING" && Date.parse(data.expiresAt) < Date.now() ? "EXPIRED" : status,
    // answerNote is what the customer wrote; "note" is the staff's own.
    note: text(data.answerNote),
  };
}

export interface ContactCodeInfo {
  found: boolean;
  channel: string | null;
  campaign: string | null;
  clickedAt: string | null;
  path: string | null;
  source: string | null;
  items: TapLine[];
  valueKes: number | null;
  /** False when some lines are missing from the value. */
  valueComplete: boolean | null;
  outcome: TapOutcome | null;
  orderReference: string | null;
}

export type TapOutcome = "SOLD" | "NOT_SOLD" | "NO_MESSAGE";

/** One thing a tap was about, as the store priced it. */
export interface TapLine {
  type: string;
  name: string;
  pack: string | null;
  quantity: number;
  lineTotalKes: number | null;
}

export function readTapLines(raw: unknown): TapLine[] {
  return (Array.isArray(raw) ? raw : []).map((l: any) => ({
    type: String(l?.type ?? "PRODUCT"),
    name: String(l?.name ?? "Item"),
    pack: text(l?.pack),
    quantity: num(l?.quantity) ?? 1,
    lineTotalKes: num(l?.lineTotalKes),
  }));
}

/** "2 x Kraft tub, Carton of 300" */
export const tapLineText = (l: TapLine) => `${l.quantity} x ${[l.name, l.pack].filter(Boolean).join(", ")}`;

export async function getContactCode(code: string): Promise<ContactCodeInfo> {
  const res = await adminFetch(`/api/v1/admin/marketing/contact-code/${encodeURIComponent(code)}`);
  if (!res.ok) throw new ConfirmError(res.status);
  const data = await res.json();
  return {
    found: !!data.found,
    channel: text(data.channel),
    campaign: text(data.campaign),
    clickedAt: text(data.clickedAt),
    path: text(data.path),
    source: text(data.source),
    items: readTapLines(data.items),
    valueKes: num(data.valueKes),
    valueComplete: typeof data.valueComplete === "boolean" ? data.valueComplete : null,
    outcome: text(data.outcome) as TapOutcome | null,
    orderReference: text(data.orderReference),
  };
}
