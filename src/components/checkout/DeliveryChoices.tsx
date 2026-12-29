import { Fragment, type ReactNode } from "react";
import { Bike, Bus, Grid2x2, Store } from "lucide-react";

export type DeliveryWay = "pickup" | "tuma" | "locker" | "manual";

export const kesWords = (n: number) => "KES " + n.toLocaleString("en-US");

const WAYS = [
  { way: "pickup", Icon: Store, title: "Pick up at our shop", text: "Weithaga Building, Ukwala Road, OTC, Nairobi CBD", tag: "No delivery fee", price: "" },
  { way: "tuma", Icon: Bike, title: "TumaBoda delivery to my doorstep", text: "A rider brings it to your door. The price depends on your location.", tag: "Most convenient", price: "By location" },
  { way: "locker", Icon: Grid2x2, title: "Chui delivery to a smart locker near you", text: "Collect from a locker near you with a code Chui sends you.", tag: "Affordable", price: "" },
  { way: "manual", Icon: Bus, title: "Manual delivery", text: "For someone outside Nairobi. We send it by courier or sacco.", tag: "Outside Nairobi", price: "Paid to courier" },
] as const;

/** The choices, all seen at once with their prices. `lockerFee` is null when the store does not offer lockers. */
export function DeliveryChoices({ way, onChoose, lockerFee, panels }: {
  way: DeliveryWay | null;
  onChoose: (way: DeliveryWay) => void;
  lockerFee: number | null;
  panels: Record<DeliveryWay, ReactNode>;
}) {
  const shown = WAYS.filter((w) => w.way !== "locker" || lockerFee !== null);
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {shown.map(({ way: w, Icon, title, text, tag, price }) => (
        <Fragment key={w}>
          <button type="button" aria-pressed={way === w} aria-expanded={way === w} data-testid={`way-${w}`} onClick={() => onChoose(w)}
            className={`flex min-h-11 w-full items-start gap-3 rounded-2xl border bg-card p-4 text-left ${way === w ? "border-primary ring-2 ring-primary" : "border-border"}`}>
            <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${way === w ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{text}</span>
              <span className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-foreground">{tag}</span>
                <span className="text-sm font-semibold text-foreground">
                  {w === "locker" && lockerFee !== null
                    ? <>{kesWords(lockerFee)} <small className="font-normal text-muted-foreground">flat fee</small></>
                    : price}
                </span>
              </span>
            </span>
          </button>
          {way === w && (
            <div className="min-w-0 rounded-2xl border border-primary/40 bg-card p-4 md:order-last md:col-span-2" data-testid={`panel-${w}`}>
              {panels[w]}
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}

export function DeliverySummary({ products, delivery, total }: { products: number; delivery: string; total: number }) {
  return (
    <dl className="space-y-1 rounded-2xl border border-border bg-card p-4 text-sm" data-testid="delivery-summary">
      <div className="flex justify-between gap-3"><dt>Products</dt><dd className="tabular-nums">{kesWords(products)}</dd></div>
      <div className="flex justify-between gap-3"><dt>Delivery</dt><dd className="text-right tabular-nums">{delivery}</dd></div>
      <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-semibold">
        <dt>Total to pay now</dt><dd className="tabular-nums">{kesWords(total)}</dd>
      </div>
    </dl>
  );
}
