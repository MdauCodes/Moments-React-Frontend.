import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatKes } from "@/components/admin/commerceUi";
import { adminResources, type ResolveBody } from "@/services/adminResources";
import {
  OUTCOME_LABEL,
  creditCap,
  validateCredit,
  type AdminIssueItem,
  type AdminResolutionReceipt,
  type IssueOutcome,
  type ResolveLine,
} from "@/lib/issueItems";

const OUTCOMES: IssueOutcome[] = ["REPLACE", "STORE_CREDIT", "NO_ACTION"];

/** Plain words for what went wrong when the store turns a resolve down. */
export function resolveErrorMessage(err: unknown): string {
  const e = err as { status?: number; message?: string } | null;
  // The store explains its own refusals (already settled, unpaid order, order fully paid by credit). Show that.
  if (e?.message && e.message !== "Something went wrong, try again") return e.message;
  if (e?.status === 409) return "This was already settled, so nothing was changed. Close this and reload the page to see the receipt.";
  return "Couldn't resolve this right now. Please try again.";
}

type Draft = { outcome: IssueOutcome | ""; credit: string };

/** Opens the receipt PDF in a new tab (the tab is opened first so the browser lets it through). */
export async function openReceiptPdf(receiptId: string) {
  const tab = typeof window !== "undefined" ? window.open("", "_blank") : null;
  try {
    const blob = await adminResources.resolutionReceipts.pdf(receiptId);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    toast.error(err instanceof Error ? err.message : "The receipt isn't available right now.");
  }
}

/** Per item: Replacement, Store credit or No action. Store credit has an amount that starts at what
 *  the customer paid and can only go down. Used for complaints and return requests with items. */
export function IssueResolveDialog<T extends { resolutionReceipt?: AdminResolutionReceipt | null }>({
  title,
  items,
  resolve,
  onResolved,
  onClose,
}: {
  title: string;
  items: AdminIssueItem[];
  resolve: (body: ResolveBody) => Promise<T>;
  onResolved: (updated: T) => void;
  onClose: () => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(items.map((it) => [it.id, { outcome: "" as const, credit: String(creditCap(it.unitPaid, it.quantity)) }])),
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<AdminResolutionReceipt | null | undefined>(undefined);

  function setDraft(id: string, patch: Partial<Draft>) {
    setDrafts((d) => ({ ...d, [id]: { ...d[id], ...patch } }));
  }

  /** Builds the request, or says what is wrong with it. */
  function build(): { body: ResolveBody } | { problem: string } {
    const lines: ResolveLine[] = [];
    for (const it of items) {
      const d = drafts[it.id];
      if (!d.outcome) return { problem: `Choose what to do for ${it.name}.` };
      if (d.outcome === "STORE_CREDIT") {
        const amount = Number(d.credit);
        const bad = validateCredit(amount, it.unitPaid, it.quantity);
        if (bad) return { problem: `${it.name}: ${bad}` };
        lines.push({ issueItemId: it.id, outcome: d.outcome, creditAmount: amount });
      } else {
        lines.push({ issueItemId: it.id, outcome: d.outcome });
      }
    }
    return { body: { items: lines, ...(note.trim() ? { staffNote: note.trim() } : {}) } };
  }

  async function submit() {
    const built = build();
    if ("problem" in built) {
      setError(built.problem);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const updated = await resolve(built.body);
      onResolved(updated);
      setDone(updated.resolutionReceipt ?? null);
      toast.success("Resolved");
    } catch (err) {
      setError(resolveErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="admin-modal-backdrop" onClick={onClose}>
      <div
        className="admin-modal"
        role="dialog"
        aria-label={title}
        style={{ maxWidth: 620 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: 0, fontSize: 16 }}>{title}</h3>

        {done !== undefined ? (
          <div data-testid="resolve-done" style={{ marginTop: 12, fontSize: 13 }}>
            <p><b>Resolved.</b> The customer has been emailed.</p>
            {done ? (
              <>
                <p style={{ marginTop: 8 }}>Receipt number: <b>{done.number}</b></p>
                {done.creditCode && (
                  <p style={{ marginTop: 4 }}>
                    Credit code: <b style={{ fontFamily: "monospace" }}>{done.creditCode}</b>
                    {" "}({formatKes(done.creditTotal)}
                    {done.creditExpiresAt ? `, expires ${new Date(done.creditExpiresAt).toLocaleDateString("en-KE")}` : ""})
                  </p>
                )}
                <div style={{ marginTop: 12 }}>
                  <button className="admin-btn admin-btn-primary" onClick={() => void openReceiptPdf(done.id)}>
                    Download receipt
                  </button>
                </div>
              </>
            ) : (
              <p style={{ marginTop: 8, color: "var(--admin-muted)" }}>The receipt will show on the page after you reload it.</p>
            )}
            <div style={{ marginTop: 14, display: "flex", justifyContent: "flex-end" }}>
              <button className="admin-btn admin-btn-ghost" onClick={onClose}>Close</button>
            </div>
          </div>
        ) : (
          <>
            <p style={{ fontSize: 12, color: "var(--admin-muted)", marginTop: 6 }}>
              Money paid is never refunded. Pick one outcome for every item. Store credit can be lower than what
              the customer paid, never higher.
            </p>
            <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
              {items.map((it) => {
                const d = drafts[it.id];
                return (
                  <div key={it.id} style={{ border: "1px solid var(--admin-border)", borderRadius: 9, padding: 10 }}>
                    <div style={{ fontSize: 13 }}>
                      <b>{it.name}</b>{it.size ? `, ${it.size}` : ""}
                      <span style={{ color: "var(--admin-muted)" }}>
                        {" "}· {it.quantity} of {it.quantityBought} bought · paid {formatKes(it.unitPaid)} each
                      </span>
                    </div>
                    <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {OUTCOMES.map((o) => (
                        <button
                          key={o}
                          type="button"
                          aria-pressed={d.outcome === o}
                          aria-label={`${OUTCOME_LABEL[o]} for ${it.name}`}
                          className={`admin-btn ${d.outcome === o ? "admin-btn-primary" : "admin-btn-ghost"}`}
                          onClick={() => setDraft(it.id, { outcome: o })}
                        >
                          {OUTCOME_LABEL[o]}
                        </button>
                      ))}
                    </div>
                    {d.outcome === "STORE_CREDIT" && (
                      <label style={{ display: "block", marginTop: 8, fontSize: 12, fontWeight: 600 }}>
                        Credit amount (KES, most {creditCap(it.unitPaid, it.quantity)})
                        <input
                          className="admin-input"
                          type="number"
                          min={0}
                          step="0.01"
                          aria-label={`Credit amount for ${it.name}`}
                          value={d.credit}
                          onChange={(e) => setDraft(it.id, { credit: e.target.value })}
                          style={{ marginTop: 4 }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
            <textarea
              rows={3}
              aria-label="Note (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optional): shown on the receipt"
              style={{ marginTop: 12, width: "100%", borderRadius: 8, border: "1px solid var(--admin-border)", padding: "8px 10px", fontSize: 13 }}
            />
            {error && <p role="alert" style={{ marginTop: 8, fontSize: 12, color: "#b91c1c" }}>{error}</p>}
            <div style={{ marginTop: 12, display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button className="admin-btn admin-btn-ghost" onClick={onClose}>Cancel</button>
              <button className="admin-btn admin-btn-primary" disabled={saving} onClick={() => void submit()}>
                {saving && <Loader2 size={14} className="mr-1 animate-spin inline" />}
                Resolve
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Read-only list of the picked items for a table cell. */
export function AdminIssueItemsSummary({ items }: { items?: AdminIssueItem[] }) {
  if (!items || items.length === 0) return null;
  return (
    <ul data-testid="admin-issue-items" style={{ marginTop: 6, paddingLeft: 0, listStyle: "none", fontSize: 11 }}>
      {items.map((it) => (
        <li key={it.id}>
          <b>{it.name}</b>{it.size ? `, ${it.size}` : ""}: {it.quantity} of {it.quantityBought} bought, paid {formatKes(it.unitPaid)} each
          {it.outcome ? (
            <span style={{ color: "var(--admin-muted)" }}>
              {" "}· {OUTCOME_LABEL[it.outcome]}{it.outcome === "STORE_CREDIT" && it.creditAmount != null ? ` ${formatKes(it.creditAmount)}` : ""}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Receipt number, credit code and download button for something already resolved. */
export function AdminReceiptLine({ receipt }: { receipt?: AdminResolutionReceipt | null }) {
  if (!receipt) return null;
  return (
    <div data-testid="admin-receipt-line" style={{ marginTop: 6, fontSize: 11 }}>
      Receipt <b>{receipt.number}</b>
      {receipt.creditCode ? <> · code <b style={{ fontFamily: "monospace" }}>{receipt.creditCode}</b></> : null}
      {" "}
      <button className="admin-btn admin-btn-ghost" style={{ padding: "2px 8px", fontSize: 11 }} onClick={() => void openReceiptPdf(receipt.id)}>
        Download receipt
      </button>
    </div>
  );
}
