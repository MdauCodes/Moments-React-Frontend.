import { toast } from "sonner";
import { ApiError } from "@/services/adminApi";
import { nairobiTimestamp } from "@/lib/serverTime";

// Mdau's WhatsApp — admins forward error reports here for triage.
const DEVELOPER_WHATSAPP = "254796814154";

function explainWhy(status: number | undefined, code: string | undefined): string {
  if (code === "VALIDATION_FAILED")
    return "The data didn't pass a validation check — check the highlighted fields.";
  if (status === 401) return "Your session has expired — sign in again.";
  if (status === 403) return "You don't have permission to do this.";
  if (status === 409) return "This conflicts with something that already exists.";
  if (status && status >= 500)
    return "The server hit an internal error — this is a bug, not something you did wrong.";
  return "An unexpected error occurred.";
}

/**
 * Rich, actionable admin error toast — replaces bare "Something went wrong" messages.
 * Shows what failed, why (where known), and a long-lived "Forward to Developer" button
 * that opens WhatsApp with a pre-filled report (message, status, code, traceId) so an
 * admin can escalate a real bug in one tap instead of describing it from memory.
 */
export function reportAdminError(err: unknown, context: string): void {
  const message = err instanceof Error ? err.message : "Something went wrong";
  const status = err instanceof ApiError ? err.status : undefined;
  const code = err instanceof ApiError ? err.code : undefined;
  const traceId = err instanceof ApiError ? err.traceId : undefined;
  const why = explainWhy(status, code);

  // An ordinary refusal (400, 409, 422): the store's own sentence is the whole answer. Not a bug, so no developer report.
  if ((status === 400 || status === 409 || status === 422) && message.trim()) {
    toast.error(message, { description: context, duration: 12000 });
    return;
  }

  const whatsappText = [
    "Moments admin dashboard error report",
    `Where: ${context}`,
    `What: ${message}`,
    status ? `Status: ${status}` : null,
    code ? `Code: ${code}` : null,
    traceId ? `Trace ID: ${traceId}` : null,
    `When: ${nairobiTimestamp()} (Nairobi)`,
  ]
    .filter(Boolean)
    .join("\n");

  toast.error(context, {
    description: `${message} — ${why}`,
    duration: 30000,
    action: {
      label: "Forward to Developer",
      onClick: () => {
        window.open(
          `https://wa.me/${DEVELOPER_WHATSAPP}?text=${encodeURIComponent(whatsappText)}`,
          "_blank",
          "noopener,noreferrer",
        );
      },
    },
  });
}

/** The store says this when TumaBoda gave no clear answer to a grouped booking: a rider may be coming, so staff check first.
 *  The words are the store's own (TumaBodaGroupBookingService). */
export const riderMayBeBooked = (reason: string | null | undefined): boolean => !!reason?.includes("may already be booked");

/** No rider is booked because the restaurant's separate delivery fee was not paid; "paid" once it is. The words are the store's own
 *  (Order.holdRiderUntilFeePaid and feePaidWhileRiderHeld). */
export const riderWaitsForFee = (reason: string | null | undefined): "unpaid" | "paid" | null =>
  reason?.startsWith("The delivery fee is now paid") ? "paid" : reason?.startsWith("The delivery fee of KES ") ? "unpaid" : null;

/**
 * TumaBoda booking failed for this order (see Order.tumabodaBookingFailureReason on the
 * backend) — a business-logic failure embedded in an otherwise-200 response, not a thrown
 * error, so it doesn't go through reportAdminError's err-based path above. Same loud,
 * hard-to-miss shape (long duration + WhatsApp escalation): a rider genuinely will not show up
 * for this order until someone retries the booking.
 */
export function reportTumaBodaBookingFailure(reference: string, reason: string): void {
  const whatsappText = [
    "Moments admin dashboard error report",
    `Where: TumaBoda delivery booking — order ${reference}`,
    `What: ${reason}`,
    `When: ${nairobiTimestamp()} (Nairobi)`,
  ].join("\n");

  const waits = riderWaitsForFee(reason);
  toast.error(waits ? `Rider not booked yet — ${reference}` : riderMayBeBooked(reason) ? `Check on TumaBoda — ${reference}` : `TumaBoda booking failed — ${reference}`, {
    description: waits || riderMayBeBooked(reason) ? reason : `${reason} — no rider has been summoned for this order. Retry from the order detail page.`,
    duration: 30000,
    action: {
      label: "Forward to Developer",
      onClick: () => {
        window.open(
          `https://wa.me/${DEVELOPER_WHATSAPP}?text=${encodeURIComponent(whatsappText)}`,
          "_blank",
          "noopener,noreferrer",
        );
      },
    },
  });
}
