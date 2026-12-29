import { Fragment, useRef, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Dialog, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { kesWords, WAYS, wayInfo, type DeliveryWay, type WayFacts } from "./deliveryWays";

export { kesWords, type DeliveryWay };

const solid = "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground";
const plain = "inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold text-primary underline underline-offset-2";

function Picture({ way, big }: { way: (typeof WAYS)[number]; big?: boolean }) {
  return (
    <span className={`relative block overflow-hidden bg-secondary ${big ? "h-36 w-full shrink-0" : "h-[88px] w-[88px] rounded-xl md:h-32 md:w-full md:rounded-none"}`}>
      <img src={way.picture} alt="" className={`h-full w-full object-cover ${way.way === "tuma" ? "object-[78%_50%]" : way.way === "locker" ? "object-bottom" : ""}`} />
      {way.logo && (
        <img src={way.logo} alt="TumaBoda" className={`absolute bottom-2 left-2 rounded-md bg-white p-1 ${big ? "h-12" : "hidden h-10 md:block"}`} />
      )}
    </span>
  );
}

/** The choices, all seen at once with their prices. The green button chooses; the rest of a card does too, as a
 *  convenience for mouse and touch. "More info" opens a window and chooses nothing by itself. */
export function DeliveryChoices({ way, onChoose, facts, panels }: {
  way: DeliveryWay | null;
  onChoose: (way: DeliveryWay) => void;
  facts: WayFacts;
  panels: Record<DeliveryWay, ReactNode>;
}) {
  const [infoFor, setInfoFor] = useState<DeliveryWay | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const { lockerFee } = facts;
  const shown = WAYS.filter((w) => w.way !== "locker" || lockerFee !== null);
  const three = shown.length === 3;
  const open = shown.find((w) => w.way === infoFor);
  const info = open ? wayInfo(open.way, facts) : null;
  return (
    <div className={`grid grid-cols-1 gap-3 ${three ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
      {shown.map((w) => {
        const on = way === w.way;
        return (
          <Fragment key={w.way}>
            <div data-testid={`card-${w.way}`} onClick={() => onChoose(w.way)}
              className={`min-w-0 cursor-pointer overflow-hidden rounded-2xl border bg-card ${on ? "border-primary ring-2 ring-primary" : "border-border hover:border-primary"}`}>
              <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 p-3 md:flex md:h-full md:flex-col md:p-0 md:pb-4">
                <Picture way={w} />
                <div className="min-w-0 md:flex md:flex-1 md:flex-col md:px-4">
                  <h3 className="text-sm font-semibold text-foreground">{w.title}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">{w.text}</p>
                  <p className="mt-2 flex flex-wrap items-center justify-between gap-2 md:mt-auto md:pt-3">
                    <span className="rounded-full bg-secondary px-2.5 py-1 text-[11px] font-semibold text-foreground">{w.tag}</span>
                    <span className="text-sm font-semibold text-foreground">
                      {w.way === "locker" && lockerFee !== null
                        ? <>{kesWords(lockerFee)} <small className="font-normal text-muted-foreground">flat fee</small></>
                        : w.price}
                    </span>
                  </p>
                </div>
                <div className="col-span-2 flex flex-wrap gap-2 md:flex-col md:px-4">
                  <button type="button" aria-pressed={on} data-testid={`way-${w.way}`}
                    onClick={(e) => { e.stopPropagation(); onChoose(w.way); }}
                    className={`flex-1 md:flex-none ${on ? "inline-flex min-h-11 items-center justify-center rounded-full border-2 border-primary bg-secondary px-4 text-sm font-semibold text-primary" : solid}`}>
                    {on ? "✓ Chosen" : w.choose}
                  </button>
                  <button type="button" className={plain} aria-label={`More info: ${w.title}`}
                    onClick={(e) => { e.stopPropagation(); opener.current = e.currentTarget; setInfoFor(w.way); }}>
                    More info
                  </button>
                </div>
              </div>
            </div>
            {on && (
              <div className={`min-w-0 rounded-2xl border border-primary/40 bg-card p-4 md:order-last ${three ? "md:col-span-3" : "md:col-span-2"}`} data-testid={`panel-${w.way}`}>
                {panels[w.way]}
              </div>
            )}
          </Fragment>
        );
      })}
      {/* Outside the cards: events from a portal still bubble through React parents, and would choose. */}
      <Dialog open={!!open} onOpenChange={(o) => { if (!o) setInfoFor(null); }}>
        {open && info && (
          <DialogPortal>
            <DialogOverlay className="z-[120]" />
            <DialogPrimitive.Content
              aria-describedby={undefined}
              onCloseAutoFocus={(e) => { e.preventDefault(); opener.current?.focus(); }}
              className="fixed left-1/2 top-1/2 z-[130] flex max-h-[88vh] w-[calc(100vw-24px)] max-w-[560px] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl bg-card shadow-xl">
              <div className="relative shrink-0">
                <Picture way={open} big />
                <DialogPrimitive.Close aria-label="Close" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-black shadow">
                  <X className="h-5 w-5" aria-hidden="true" />
                </DialogPrimitive.Close>
              </div>
              <div className="min-h-0 overflow-y-auto px-4 py-4 text-sm">
                <DialogTitle className="font-display text-xl leading-snug">{open.title}</DialogTitle>
                <h4 className="mt-3 font-bold text-primary">How it works</h4>
                <ol className="list-decimal pl-5">{info.steps.map((s) => <li key={s} className="my-1">{s}</li>)}</ol>
                <dl className="mt-3 border-t border-border">
                  {info.facts.map(([t, v]) => (
                    <div key={t} className="grid grid-cols-[104px_minmax(0,1fr)] gap-2 border-b border-border py-2">
                      <dt className="text-muted-foreground">{t}</dt>
                      <dd className="font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
                <h4 className="mt-3 font-bold text-primary">Good to know</h4>
                <ul className="list-disc pl-5">{info.know.map((s) => <li key={s} className="my-1">{s}</li>)}</ul>
              </div>
              <div className="flex shrink-0 gap-2 border-t border-border p-3">
                <button type="button" className={`flex-1 ${solid}`} onClick={() => { onChoose(open.way); setInfoFor(null); }}>
                  {open.choose}
                </button>
                <DialogPrimitive.Close className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-5 text-sm font-semibold">
                  Close
                </DialogPrimitive.Close>
              </div>
            </DialogPrimitive.Content>
          </DialogPortal>
        )}
      </Dialog>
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
