// Staff list of WhatsApp taps (WHATSAPP-TAPS-CONTRACT.md, section 2).
import { adminJson } from "@/services/adminApi";
import { readTapLines, type TapLine, type TapOutcome } from "@/services/orderConfirmApi";

export interface ContactTap {
  id: string;
  code: string;
  clickedAt: string;
  channel: string | null;
  campaign: string | null;
  path: string | null;
  items: TapLine[];
  valueKes: number | null;
  valueComplete: boolean;
  outcome: TapOutcome | null;
  outcomeAt: string | null;
  outcomeBy: string | null;
  orderId: string | null;
  orderReference: string | null;
}

export interface ContactTapPage {
  total: number;
  page: number;
  size: number;
  taps: ContactTap[];
}

const BASE = "/api/v1/admin/marketing/contact-taps";

const readTap = (t: any): ContactTap => ({
  ...t,
  items: readTapLines(t?.items),
  valueKes: t?.valueKes ?? null,
  valueComplete: t?.valueComplete !== false,
  outcome: t?.outcome && t.outcome !== "NONE" ? t.outcome : null,
});

export async function listContactTaps(q: {
  from: string;
  to: string;
  outcome?: TapOutcome | "NONE" | "";
  page: number;
  size: number;
}): Promise<ContactTapPage> {
  const params = new URLSearchParams({ from: q.from, to: q.to, page: String(q.page), size: String(q.size) });
  if (q.outcome) params.set("outcome", q.outcome);
  const data = await adminJson<any>(`${BASE}?${params}`);
  return { total: data?.total ?? 0, page: data?.page ?? q.page, size: data?.size ?? q.size, taps: (data?.taps ?? []).map(readTap) };
}

export async function setTapOutcome(id: string, outcome: TapOutcome | null): Promise<ContactTap> {
  return readTap(
    await adminJson<any>(`${BASE}/${encodeURIComponent(id)}/outcome`, {
      method: "PUT",
      body: JSON.stringify({ outcome }),
    }),
  );
}
