import { useEffect, useState, type ReactNode } from "react";

/** Watches an element (give `ref` to it) and says whether it is on screen. A callback ref, so it also works for an
 *  element drawn later (after "Loading"). Without IntersectionObserver (old browsers, tests) it says false, so the
 *  floating buttons stay up and nobody is left without a way to buy. */
export function useOnScreen<T extends HTMLElement>(): { ref: (el: T | null) => void; onScreen: boolean } {
  const [el, setEl] = useState<T | null>(null);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    if (!el || typeof IntersectionObserver === "undefined") { setOnScreen(false); return; }
    const io = new IntersectionObserver((entries) => setOnScreen(entries.some((e) => e.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, [el]);
  return { ref: setEl, onScreen };
}

/**
 * The combo page's floating buttons, bottom right: small ones above, the main one (Add to cart) at the bottom.
 * They sit above the phone's bottom bar and above the chat button, and step aside while `hide` is true (the page's
 * own Add to cart button is on screen), so a button is never shown twice.
 */
export function ComboFab({ hide, children, testId = "combo-fab" }: { hide: boolean; children: ReactNode; testId?: string }) {
  return (
    <div
      className={`fixed right-4 z-40 flex flex-col items-end gap-3 transition-all duration-200 sm:right-6 ${hide ? "pointer-events-none translate-y-4 opacity-0" : "opacity-100"}`}
      style={{ bottom: "calc(var(--bottom-nav-height, 0px) + 80px)" }}
      aria-hidden={hide || undefined}
      data-testid={testId}
    >
      {children}
    </div>
  );
}

const SMALL = "inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-semibold text-foreground shadow-lg shadow-black/15 transition hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2";
const MAIN = "inline-flex min-h-[56px] items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground shadow-xl shadow-black/25 transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2";

/** A small floating button, for a second action (add a product, swap products). */
export function FabSmall({ icon, children, onClick, testId, tabbable = true }: { icon: ReactNode; children: ReactNode; onClick: () => void; testId?: string; tabbable?: boolean }) {
  return <button type="button" onClick={onClick} className={SMALL} data-testid={testId} tabIndex={tabbable ? undefined : -1}>{icon}{children}</button>;
}

/** The main floating button: the words, then the price when there is one. */
export function FabMain({ icon, children, price, onClick, disabled, testId, tabbable = true }: { icon: ReactNode; children: ReactNode; price?: string | null; onClick: () => void; disabled?: boolean; testId?: string; tabbable?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={MAIN} data-testid={testId} tabIndex={tabbable ? undefined : -1}>
      {icon}<span>{children}</span>
      {price && <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold" data-testid="fab-price">{price}</span>}
    </button>
  );
}
