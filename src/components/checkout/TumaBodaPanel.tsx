import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { kesWords } from "./DeliveryChoices";

const solid = "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground";
const line = "inline-flex min-h-11 items-center justify-center rounded-full border border-primary/40 bg-background px-4 text-sm font-semibold text-primary";
const warn = "rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950";

/** Shown to a restaurant member when TumaBoda's balance is too low right now. */
export function DeliveryMayChange() {
  return (
    <p role="note" data-testid="delivery-may-change" className={warn}>
      Moments staff may change this delivery to another way that suits you better. We will tell you if we do.
    </p>
  );
}

export interface TumaBodaPanelProps {
  /** The address search, shown until an address (or a county) is given. */
  search: ReactNode;
  addressText: string | null;
  onChangeAddress: () => void;
  countyPicker: ReactNode;
  checking: boolean;
  /** TumaBoda does not go there. */
  notReached: boolean;
  /** TumaBoda (or the check) did not answer: the address is kept and can be tried again. */
  down: boolean;
  onRetry: () => void;
  quote: { mode: "UPFRONT" | "POD"; feeKes: number; mayChange?: boolean } | null;
  /** Only a county so far: the rider still needs an exact address. */
  pin: ReactNode;
  lockersOffered: boolean;
  onLockers: () => void;
  onManual: () => void;
  /** Only for an address in the CBD. */
  cbd: null | { byHand: boolean; feeKes: number; freeFromKes: number; free: boolean; onPick: (byHand: boolean) => void };
  /** Who receives a hand delivery. */
  handFields: ReactNode;
}

export function TumaBodaPanel(p: TumaBodaPanelProps) {
  if (p.addressText === null) return <>{p.search}</>;
  const elsewhere = (
    <>
      {p.lockersOffered && <button type="button" className={solid} onClick={p.onLockers}>See lockers near you</button>}
      <button type="button" className={line} onClick={p.onManual}>Manual delivery</button>
    </>
  );
  const byHand = p.cbd?.byHand ?? false;
  const riderFee = p.quote ? `${kesWords(p.quote.feeKes)}${p.quote.mode === "POD" ? ", paid on delivery" : ""}` : null;
  const riderGone = p.notReached || p.down;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background/60 p-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Your delivery address</p>
          <p className="break-words font-medium">{p.addressText}</p>
        </div>
        <button type="button" onClick={p.onChangeAddress} className="min-h-11 shrink-0 text-xs font-semibold underline underline-offset-2">
          Change
        </button>
      </div>
      {p.countyPicker}
      {p.cbd && (
        <fieldset className="rounded-xl bg-secondary p-3">
          <legend className="sr-only">Who should bring it?</legend>
          <p className="font-semibold" aria-hidden="true">You are in Nairobi CBD. Who should bring it?</p>
          <label className="flex min-h-11 items-center gap-2">
            <input type="radio" name="cbd-who" checked={byHand} onChange={() => p.cbd!.onPick(true)} />
            <span>
              Our own team, by hand:{" "}
              {p.cbd.free
                ? `free, because your order is ${kesWords(p.cbd.freeFromKes)} or more`
                : `${kesWords(p.cbd.feeKes)} (free on orders of ${kesWords(p.cbd.freeFromKes)} or more)`}
            </span>
          </label>
          {!riderGone && (
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="cbd-who" checked={!byHand} onChange={() => p.cbd!.onPick(false)} />
              <span>TumaBoda rider{riderFee ? `: ${riderFee}` : ""}</span>
            </label>
          )}
          {p.down && <p className="text-muted-foreground">TumaBoda is not available right now.</p>}
        </fieldset>
      )}
      {byHand ? p.handFields : p.checking ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Calculating delivery fee…
        </p>
      ) : p.notReached ? (
        <div className={warn} role="status">
          <p className="font-semibold">TumaBoda does not reach this address yet</p>
          <p>You can still get your order another way:</p>
          <div className="mt-2 flex flex-wrap gap-2">{elsewhere}</div>
        </div>
      ) : p.down ? (
        <div className={warn} role="status">
          <p className="font-semibold">TumaBoda is not available right now</p>
          <p>Your address is saved. Try again, or choose another way:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={line} onClick={p.onRetry}>Try again</button>
            {elsewhere}
          </div>
        </div>
      ) : p.pin ? p.pin : p.quote ? (
        <div className="rounded-xl bg-secondary p-3" role="status">
          {p.quote.mode === "POD" ? (
            <p><span className="font-semibold">Pay {kesWords(p.quote.feeKes)} via M-Pesa</span> when your rider arrives, not charged now.</p>
          ) : (
            <>
              <p className="font-semibold">Delivery to your door: {kesWords(p.quote.feeKes)}</p>
              <p>Added to your total and paid now with your order.</p>
            </>
          )}
          {p.quote.mayChange && <div className="mt-2"><DeliveryMayChange /></div>}
        </div>
      ) : null}
    </div>
  );
}
