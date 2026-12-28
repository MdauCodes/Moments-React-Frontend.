import type { CustomerOrder } from "@/services/orderStore";

const CALL_YOU = ["COMING_BACK", "RETURNED", "PARCEL_PROBLEM"];

/** Where a locker order goes and what happens next, for the customer. The opening code comes from Chui, never from us. */
export function LockerNote({ order }: { order: CustomerOrder }) {
  if (order.fulfillmentType !== "CHUI_LOCKER") return null;
  const status = order.statusV2 ?? "";
  // Without the email, the store sends no locker name, so there may be nothing to say.
  if (!order.chuiLockerName && status !== "IN_LOCKER" && !CALL_YOU.includes(status)) return null;
  return (
    <div className="mt-4 rounded-xl border border-border bg-background/60 p-3 text-sm">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">Parcel locker</p>
      {order.chuiLockerName && <p className="font-medium">{order.chuiLockerName}</p>}
      {status === "IN_LOCKER" && (
        <p className="mt-1">
          Your order is in the locker. Chui has sent you the code that opens it. Please collect it within 3 days.
        </p>
      )}
      {CALL_YOU.includes(status) && <p className="mt-1">We will call you to agree the next step.</p>}
    </div>
  );
}
