import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { apiUrl } from "@/config/api";
import { authFetch } from "@/contexts/AuthContext";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import {
  reasonNeedsItems,
  storeSupportsItems,
  validatePicks,
  claimableOf,
  type IssueItemView,
  type IssuePick,
  type PickableItem,
} from "@/lib/issueItems";
import { IssueItemPicker } from "@/components/orders/IssueItemPicker";
import { IssueItemsList } from "@/components/orders/IssueItemsList";

export type HelpIntent = "problem" | "return";

/** Only the two values our emails send; anything else is ignored. */
export function parseHelp(value: string | null | undefined): HelpIntent | null {
  return value === "problem" || value === "return" ? value : null;
}

export const COMPLAINT_REASONS = [
  { value: "NOT_RECEIVED", label: "Not received" },
  { value: "LATE", label: "Late" },
  { value: "DAMAGED", label: "Damaged" },
  { value: "WRONG_ITEM", label: "Wrong item" },
  { value: "MISSING_ITEM", label: "Missing item" },
  { value: "QUALITY", label: "Quality" },
  { value: "DELIVERY_RIDER", label: "Delivery rider" },
  { value: "PAYMENT", label: "Payment" },
  { value: "OTHER", label: "Something else" },
] as const;

export type ComplaintAuth =
  | { kind: "guest"; email: string; accessToken: string }
  | { kind: "account" };

export type Complaint = {
  id: string | number;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  /** The items the customer picked, with how each was settled. New store field. */
  items?: IssueItemView[];
};

export const COMPLAINT_MIN = 10;
export const COMPLAINT_MAX = 2000;

const STATUS_LABEL: Record<string, string> = {
  OPEN: "Open",
  IN_PROGRESS: "Being looked at",
  RESOLVED: "Resolved",
};

function complaintsPath(reference: string, auth: ComplaintAuth) {
  const ref = encodeURIComponent(reference);
  return auth.kind === "guest"
    ? `/api/v1/orders/track/${ref}/complaint`
    : `/api/v1/customer/orders/${ref}/complaint`;
}

function guestHeaders(auth: ComplaintAuth): Record<string, string> {
  return auth.kind === "guest"
    ? { "X-Order-Email": auth.email, "X-Order-Access-Token": auth.accessToken }
    : {};
}

async function send(url: string, auth: ComplaintAuth, init: RequestInit): Promise<Response> {
  const merged = { ...init, headers: { ...(init.headers as Record<string, string>), ...guestHeaders(auth) } };
  return auth.kind === "account" ? authFetch(url, merged) : fetch(url, merged);
}

async function listComplaints(reference: string, auth: ComplaintAuth): Promise<Complaint[]> {
  try {
    const res = await send(apiUrl(`${complaintsPath(reference, auth)}s`), auth, {});
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as Complaint[]) : [];
  } catch {
    return [];
  }
}

async function submitComplaint(
  reference: string,
  auth: ComplaintAuth,
  body: { reason: string; details: string; contactPhone?: string; items?: IssuePick[] },
): Promise<void> {
  const res = await send(apiUrl(complaintsPath(reference, auth)), auth, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(
      err.message ?? (res.status === 429 ? "Too many reports. Please try again later." : "Couldn't send your report right now."),
    );
  }
}

export function ComplaintForm({
  reference,
  auth,
  orderItems,
  onCancel,
  onSent,
}: {
  reference: string;
  auth: ComplaintAuth;
  /** The order's lines. When the store sends item ids, problems about specific items ask which ones. */
  orderItems?: readonly PickableItem[];
  onCancel?: () => void;
  onSent?: (picks: IssuePick[]) => void;
}) {
  const [reason, setReason] = useState<string>("NOT_RECEIVED");
  const [details, setDetails] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picks, setPicks] = useState<IssuePick[]>([]);
  const inFlight = useRef(false);
  const { companyPhone, whatsappNumber } = useSiteConfig();

  const length = details.trim().length;
  const needsItems = reasonNeedsItems(reason) && storeSupportsItems(orderItems);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    if (length < COMPLAINT_MIN || length > COMPLAINT_MAX) {
      setError(`Please describe the problem in ${COMPLAINT_MIN} to ${COMPLAINT_MAX} characters.`);
      return;
    }
    if (needsItems) {
      const problem = validatePicks(picks, orderItems);
      if (problem) {
        setError(problem);
        return;
      }
    }
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await submitComplaint(reference, auth, {
        reason,
        details: details.trim(),
        ...(phone.trim() ? { contactPhone: phone.trim() } : {}),
        ...(needsItems ? { items: picks } : {}),
      });
      setSent(true);
      toast.success("Report sent");
      onSent?.(needsItems ? picks : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send your report right now.");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div role="status" className="mt-4 rounded-2xl border border-border bg-card p-5 text-sm">
        Thank you. We have your report and our team will contact you soon.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 rounded-2xl border border-border bg-card p-5">
      <div className="grid gap-3">
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground" htmlFor="complaint-order">
          Order number
        </label>
        <input
          id="complaint-order"
          readOnly
          value={reference}
          className="w-full rounded-xl border border-border bg-secondary px-4 py-2.5 text-sm"
        />
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground" htmlFor="complaint-reason">
          What went wrong
        </label>
        <select
          id="complaint-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50"
        >
          {COMPLAINT_REASONS.map((r) => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
        {needsItems && (
          <IssueItemPicker items={orderItems ?? []} value={picks} onChange={setPicks} idPrefix="complaint-item" />
        )}
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground" htmlFor="complaint-details">
          Details
        </label>
        <textarea
          id="complaint-details"
          rows={4}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          maxLength={COMPLAINT_MAX}
          placeholder="Tell us what happened"
          className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50"
        />
        <p className="text-right text-xs text-muted-foreground" data-testid="complaint-counter">
          {length} / {COMPLAINT_MAX}
        </p>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground" htmlFor="complaint-phone">
          Phone (optional)
        </label>
        <input
          id="complaint-phone"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          maxLength={20}
          placeholder="Best number to reach you"
          className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50"
        />
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="rounded-full border border-border px-4 py-2 text-xs hover:bg-secondary">
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
        >
          {submitting ? "Sending..." : "Send report"}
        </button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Prefer to talk it through? Call{" "}
        <a href={`tel:${companyPhone.replace(/[^\d+]/g, "")}`} className="underline hover:text-foreground">{companyPhone}</a>
        {" "}or{" "}
        <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer" className="underline hover:text-foreground">WhatsApp us</a>.
      </p>
    </form>
  );
}

/** Heading, earlier reports and the form. Shared by the guest track page and the account order
 *  page. Only mount this once the order is verified (or the customer is signed in). */
export function ComplaintSection({
  reference,
  auth,
  orderItems,
  trackedComplaints,
  defaultOpen = false,
  scrollOnOpen = false,
}: {
  reference: string;
  auth: ComplaintAuth;
  orderItems?: readonly PickableItem[];
  /** Complaints (with items) from the tracking lookup, used when the list call sends no items. */
  trackedComplaints?: { id: string | number; items?: IssueItemView[] }[];
  defaultOpen?: boolean;
  scrollOnOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [items, setItems] = useState<Complaint[]>([]);
  const [justClaimed, setJustClaimed] = useState<Record<string, number>>({});
  const wrapRef = useRef<HTMLDivElement>(null);
  const authKey = auth.kind === "guest" ? `${auth.email}|${auth.accessToken}` : "account";

  useEffect(() => {
    let cancelled = false;
    void listComplaints(reference, auth).then((r) => { if (!cancelled) setItems(r); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference, authKey]);

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  useEffect(() => {
    if (scrollOnOpen) wrapRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [scrollOnOpen]);

  // Items reported a moment ago are not offered again until the order is reloaded.
  const adjustedItems = orderItems?.map((it) =>
    it.id && justClaimed[it.id] ? { ...it, claimable: Math.max(0, claimableOf(it) - justClaimed[it.id]) } : it,
  );
  const itemsFor = (c: Complaint) =>
    c.items ?? trackedComplaints?.find((t) => String(t.id) === String(c.id))?.items;

  return (
    <div ref={wrapRef} className="mt-8" data-testid="complaint-section">
      <h2 className="font-display text-lg">Report a problem with this order</h2>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-2 text-xs text-muted-foreground underline hover:text-foreground"
        >
          Report a problem
        </button>
      )}
      {open && (
        <ComplaintForm
          reference={reference}
          auth={auth}
          orderItems={adjustedItems}
          onCancel={() => setOpen(false)}
          onSent={(picks) => {
            setJustClaimed((prev) => {
              const next = { ...prev };
              for (const p of picks) next[p.orderItemId] = (next[p.orderItemId] ?? 0) + p.quantity;
              return next;
            });
            void listComplaints(reference, auth).then(setItems);
          }}
        />
      )}
      {items.length > 0 && (
        <ul className="mt-4 space-y-2" aria-label="Earlier reports">
          {items.map((c) => (
            <li key={c.id} className="rounded-xl border border-border bg-card p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {COMPLAINT_REASONS.find((r) => r.value === c.reason)?.label ?? c.reason}
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 font-semibold">
                  {STATUS_LABEL[c.status] ?? c.status}
                </span>
              </div>
              <p className="mt-1 text-muted-foreground">{c.details}</p>
              <IssueItemsList items={itemsFor(c)} />
              <p className="mt-1 text-[11px] text-muted-foreground">{new Date(c.createdAt).toLocaleString("en-KE")}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
