import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ConfirmLinkCreated, ConfirmStatus } from "@/services/orderConfirmApi";

export interface AttachedLink extends ConfirmLinkCreated {
  status: ConfirmStatus;
  note: string | null;
  /** The delivery fee the customer was shown (undefined: none was). */
  sentFee: number | undefined;
}

interface Props {
  link: AttachedLink | null;
  busy: boolean;
  phone: string;
  customerName: string;
  deliveryFee: number | undefined;
  onSend: () => void;
  onRemove: () => void;
}

const STATE_TEXT: Record<ConfirmStatus, string> = {
  PENDING: "Waiting for the customer to answer.",
  CONFIRMED: "The customer confirmed this order. Items are locked.",
  CHANGES: "The customer says something is wrong.",
  USED: "This link has already been used for an order.",
  EXPIRED: "This link has expired.",
};

/** "Send for confirmation" and what happened to it. Staff send the message themselves. */
export function ConfirmLinkPanel({ link, busy, phone, customerName, deliveryFee, onSend, onRemove }: Props) {
  if (!link) {
    return (
      <div className="space-y-1.5">
        <Button type="button" variant="outline" disabled={busy} onClick={onSend}>
          {busy ? "Making the link…" : "Send for confirmation"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {deliveryFee === undefined
            ? "The delivery fee is not known, so the customer's page will say it is not included yet."
            : "The customer checks the items on their phone before paying."}
        </p>
      </div>
    );
  }
  const digits = phone.replace(/\D/g, "").replace(/^0/, "254").replace(/^([17]\d{8})$/, "254$1");
  const message = `Hi ${customerName.trim().split(/\s+/)[0] || ""}, please check your order from Moments Packaging before you pay: ${link.url}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.url);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy. Select the link and copy it.");
    }
  };
  return (
    <div className="space-y-2">
      <p role="status" className="text-sm font-medium">
        {STATE_TEXT[link.status]}
      </p>
      {link.note && <p className="rounded-md border bg-muted p-2 text-sm">{link.note}</p>}
      {/* The store refuses the order only when the fee went up from what the customer was shown. */}
      {link.sentFee !== undefined && deliveryFee !== undefined && deliveryFee > link.sentFee && (
        <p className="text-xs text-amber-600">
          The delivery fee is now higher than the customer confirmed. A new link is needed: remove this one and send another.
        </p>
      )}
      <p className="select-all break-all text-xs text-muted-foreground">{link.url}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={copy}>
          Copy link
        </Button>
        <Button asChild size="sm" variant="outline">
          <a href={`https://wa.me/${digits}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
            Open WhatsApp to customer
          </a>
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
          Remove link{link.status === "CONFIRMED" ? " to edit items" : ""}
        </Button>
      </div>
    </div>
  );
}
