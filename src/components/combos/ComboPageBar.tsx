import { useEffect, type ReactNode } from "react";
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

/** The page's one main button: "Add to cart, KSh 2,666", or "View cart" after adding. */
export function ComboPageButton({ action, price, testId, viewTestId, className = "" }: { action: ComboPageAction; price: number | null; testId: string; viewTestId: string; className?: string }) {
  const look = `min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-center text-sm font-bold text-primary-foreground hover:bg-primary/90 ${className}`;
  if (action.added) {
    return (
      <Link to="/cart" className={look} data-testid={viewTestId}>
        <ShoppingCart className="h-5 w-5 shrink-0" aria-hidden="true" />View cart
      </Link>
    );
  }
  return (
    <button type="button" onClick={action.onClick} disabled={action.disabled} className={`${look} disabled:cursor-not-allowed disabled:opacity-50`} data-testid={testId}>
      {action.busyLabel ?? (price != null ? `${action.verb}, ${ksh(price)}` : action.verb)}
    </button>
  );
}

/** Phones: a bar fixed just above the bottom menu. While it is there the page gets room at its very end
 *  (styles.css, data-combo-bar), so it never sits on the last content or the footer. Sheets open above it. */
export function ComboPageBar({ children }: { children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.comboBar = "on";
    return () => { delete root.dataset.comboBar; };
  }, []);
  return (
    <div className="fixed inset-x-0 z-40 border-t border-border bg-background px-4 py-3 md:hidden" style={{ bottom: "var(--bottom-nav-height, 0px)" }} data-testid="sticky-bar">
      {children}
    </div>
  );
}
