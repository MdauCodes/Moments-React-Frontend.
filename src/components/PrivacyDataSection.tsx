import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { InlineProgress } from "@/components/InlineProgress";
import { accountPrivacyStore } from "@/services/accountPrivacyStore";

const inputCls =
  "w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50";

/**
 * Right of access / portability + right to erasure (ODPC / Data Protection Act, 2019). Both
 * requests are queued for admin review — see ChangeRequestService/AccountDeletionService on the
 * backend. "Deletion" closes the account: the details are kept (see the privacy policy) and staff
 * can open it again. It still needs an OTP before it is queued. Self-contained styling (not dependent on either
 * dashboard's own card wrapper) so it's shared between the Individual Shopper profile page and
 * the Business Account dashboard rather than forked per page.
 */
export function PrivacyDataSection() {
  const [exporting, setExporting] = useState(false);
  const [deleteStage, setDeleteStage] = useState<"idle" | "otp-sent" | "pending" | "requesting" | "confirming">("idle");
  const [otp, setOtp] = useState("");
  const [closesOn, setClosesOn] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // A request made earlier must still show here, with the way to cancel it that the email promises.
  useEffect(() => {
    let left = false;
    accountPrivacyStore.getDeletionStatus()
      .then((s) => {
        if (left || (!s.pending && !s.awaitingAdminApproval)) return;
        setClosesOn(s.scheduledDeletionAt);
        setDeleteStage("pending");
      })
      .catch(() => { /* the button below still works; the server refuses a second request */ });
    return () => { left = true; };
  }, []);

  async function cancelDeletion() {
    setCancelling(true);
    try {
      const { message } = await accountPrivacyStore.cancelDeletion();
      toast.success(message);
      setClosesOn(null);
      setOtp("");
      setDeleteStage("idle");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to cancel the deletion.");
    } finally {
      setCancelling(false);
    }
  }

  async function requestExport() {
    setExporting(true);
    try {
      const { message } = await accountPrivacyStore.requestDataExport();
      toast.success(message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to request data export.");
    } finally {
      setExporting(false);
    }
  }

  async function requestDeletion() {
    setDeleteStage("requesting");
    try {
      const { message } = await accountPrivacyStore.requestDeletion();
      toast.success(message);
      setDeleteStage("otp-sent");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to request account deletion.");
      setDeleteStage("idle");
    }
  }

  async function confirmDeletion(e: React.FormEvent) {
    e.preventDefault();
    if (otp.trim().length !== 6) return;
    setDeleteStage("confirming");
    try {
      const { message } = await accountPrivacyStore.confirmDeletion(otp.trim());
      toast.success(message);
      setDeleteStage("pending");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid or expired code.");
      setDeleteStage("otp-sent");
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-background/40 p-5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-3.5 w-3.5 text-muted-foreground" />
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Privacy & data</p>
      </div>
      <div className="mt-3.5 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-sm font-medium text-foreground">Download your data</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Get a copy of everything we hold about you — profile, orders, wishlist, business account and enquiries.
          </p>
          <button
            type="button"
            onClick={requestExport}
            disabled={exporting}
            className="mt-3 inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-secondary disabled:opacity-60"
          >
            {exporting && <InlineProgress size="sm" />} Request my data
          </button>
        </div>

        <div>
          <p className="text-sm font-medium text-destructive">Delete your account</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Closes your account 14 days after we approve it. Nobody can sign in to it and marketing about it stops. We
            keep your details only as our <a href="/privacy" className="underline">privacy policy</a> explains.
          </p>
          {deleteStage === "idle" && (
            <button
              type="button"
              onClick={requestDeletion}
              className="mt-3 inline-flex items-center gap-2 rounded-full border border-destructive/40 px-4 py-2 text-xs font-semibold text-destructive hover:bg-destructive/5"
            >
              Request account deletion
            </button>
          )}
          {deleteStage === "requesting" && (
            <span className="mt-3 inline-flex items-center gap-2 text-xs text-muted-foreground"><InlineProgress size="sm" /> Sending code…</span>
          )}
          {(deleteStage === "otp-sent" || deleteStage === "confirming") && (
            <form onSubmit={confirmDeletion} className="mt-3 flex flex-wrap items-center gap-2">
              <input
                className={inputCls}
                style={{ maxWidth: 130 }}
                placeholder="6-digit code"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              />
              <button
                type="submit"
                disabled={deleteStage === "confirming" || otp.trim().length !== 6}
                className="inline-flex items-center gap-2 rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {deleteStage === "confirming" && <InlineProgress size="sm" />} Confirm
              </button>
            </form>
          )}
          {deleteStage === "pending" && (
            <div className="mt-3 grid justify-items-start gap-2">
              <p className="text-xs text-muted-foreground">
                {closesOn
                  ? `Your account closes on ${new Date(closesOn).toLocaleDateString("en-KE", { dateStyle: "long", timeZone: "Africa/Nairobi" })}.`
                  : "Submitted for review. You'll get an email once it's approved."}
              </p>
              <button
                type="button"
                onClick={cancelDeletion}
                disabled={cancelling}
                className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-secondary disabled:opacity-60"
              >
                {cancelling && <InlineProgress size="sm" />} Cancel deletion
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
