import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ShoppingCart } from "lucide-react";
import { ksh } from "@/lib/comboSaving";

export interface ComboPageAction {
  /** "Add to cart" or "Save changes". */
  verb: string;
  /** Shown while the cart is being written. */
  busyLabel: string | null;
  disabled: boolean;
  onClick: () => void;
  /** True once added: the button becomes View cart. */
  added: boolean;
}

/** The page's main button: "Add to cart, KSh 2,666"; after adding, "View cart" with a smaller "Add another". */
export function ComboPageButton({ action, price, testId, viewTestId, className = "" }: { action: ComboPageAction; price: number | null; testId: string; viewTestId: string; className?: string }) {
  const main = "inline-flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-center text-sm font-bold text-primary-foreground hover:bg-primary/90";
  return (
    <div className={`w-full gap-2 ${className}`}>
      {action.added ? (
        <>
          <Link to="/cart" className={main} data-testid={viewTestId}>
            <ShoppingCart className="h-5 w-5 shrink-0" aria-hidden="true" />View cart
          </Link>
          <button type="button" onClick={action.onClick} disabled={action.disabled} data-testid={`${testId}-again`}
            className="inline-flex min-h-[52px] shrink-0 items-center justify-center rounded-full border border-forest px-4 text-sm font-semibold text-forest hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">
            {action.busyLabel ?? "Add another"}
          </button>
        </>
      ) : (
        <button type="button" onClick={action.onClick} disabled={action.disabled} className={`${main} disabled:cursor-not-allowed disabled:opacity-50`} data-testid={testId}>
          {action.busyLabel ?? (price != null ? `${action.verb}, ${ksh(price)}` : action.verb)}
        </button>
      )}
    </div>
  );
}

/** Phones and tablets: a bar fixed just above the bottom menu (from md there is none, and the left side is left
 *  clear for the WhatsApp button). While it is there the page gets room at its very end
 *  (styles.css, data-combo-bar), so it never sits on the last content or the footer. Sheets open above it. */
export function ComboPageBar({ children }: { children: ReactNode }) {
  const barRef = useRef<HTMLDivElement>(null);
  // The cookie question reads this height and sits above the bar, so "Add to cart" is never hidden (0 when the bar is).
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const style = document.documentElement.style;
    const sync = () => style.setProperty("--combo-bar-height", `${el.getBoundingClientRect().height}px`);
    sync();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      style.removeProperty("--combo-bar-height");
    };
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.comboBar = "on";
    return () => { delete root.dataset.comboBar; };
  }, []);
  return (
    <div ref={barRef} className="fixed inset-x-0 z-40 border-t border-border bg-background px-4 py-3 md:pl-56 lg:hidden" style={{ bottom: "var(--bottom-nav-height, 0px)" }} data-testid="sticky-bar">
      {children}
    </div>
  );
}
