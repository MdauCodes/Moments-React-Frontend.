import { useRef, useState } from "react";
import { FileDown } from "lucide-react";
import { toast } from "sonner";
import { kes, type ResolutionReceiptSummary } from "@/lib/issueItems";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(n);

/** Receipts for complaints and returns that our team has settled, listed next to the payment
 *  receipt. `download` fetches the PDF with whatever proof of ownership the page already has. */
export function ResolutionReceipts({
  receipts,
  download,
}: {
  receipts?: ResolutionReceiptSummary[] | null;
  download: (receiptId: string) => Promise<Blob>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const pending = useRef<Window | null>(null);

  if (!receipts || receipts.length === 0) return null;

  async function open(id: string) {
    // Opened inside the click, before the fetch, so the browser does not block the new tab.
    pending.current?.close();
    pending.current = typeof window !== "undefined" ? window.open("", "_blank") : null;
    setBusyId(id);
    try {
      const blob = await download(id);
      const url = URL.createObjectURL(blob);
      if (pending.current) pending.current.location.href = url;
      else window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      pending.current?.close();
      toast.error(err instanceof Error ? err.message : "That receipt isn't available right now.");
    } finally {
      pending.current = null;
      setBusyId(null);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-border bg-background/60 p-3" data-testid="resolution-receipts">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">Resolution receipts</p>
      <ul className="mt-2 space-y-2">
        {receipts.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <p className="font-semibold">{r.number}</p>
              <p className="text-muted-foreground">
                {new Date(r.createdAt).toLocaleDateString("en-KE")}
                {r.creditTotal > 0 ? ` · Store credit ${fmt(r.creditTotal)}` : ""}
              </p>
              {r.creditCode && (
                <p className="text-muted-foreground">
                  Credit code <span className="font-mono font-semibold text-foreground">{r.creditCode}</span>
                  {r.creditExpiresAt ? `, valid until ${new Date(r.creditExpiresAt).toLocaleDateString("en-KE")}` : ""}
                </p>
              )}
              {r.creditCode && typeof r.creditBalance === "number" && (
                <p className="text-muted-foreground">
                  Balance <span className="font-semibold text-foreground">{kes(r.creditBalance)}</span>
                  {r.creditBalance > 0 ? ". Leftover stays on the code for your next order." : ""}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={busyId === r.id}
              onClick={() => void open(r.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5" /> Download
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
