import { YearEndGreeting } from "@/components/christmas/YearEndGreeting";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { SantaHat } from "@/components/christmas/SantaHat";
import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { Menu, X, ChevronDown, Search, ShoppingCart, User, HelpCircle, MessageSquareText } from "lucide-react";
import { useEnquiry } from "@/contexts/EnquiryContext";
import { categories } from "@/data/products";
import { SearchCommand } from "@/components/SearchCommand";
import { ShopMegaMenu } from "@/components/ShopMegaMenu";
import { useCart } from "@/contexts/CartContext";
import { useCartBump } from "@/hooks/useCartBump";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { api, type Segment, type Category as TaxCategory, type Subcategory } from "@/services/api";

/**
 * Commerce-first nav. Categories live inside the "Shop" dropdown so the
 * top bar stays uncluttered. Deals & Enterprise sit alongside as siblings.
 */
type SimpleNav = { to: string; label: string };

/** An icon with its word underneath (owner, 2026-11-01): every header control says what it does,
 *  so nobody has to guess what a picture means. Same look as the phone's bottom bar. */
const LABELLED_ICON =
  "flex h-12 min-w-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 text-[11px] font-medium leading-none transition-colors";

// Order: [Shop dropdown], Why Moments, Company, Sustainability, Track Order, Deals.
const navAfterShop: readonly SimpleNav[] = [
  { to: "/combos", label: "Combos" },
  { to: "/discover", label: "Why Moments" },
  { to: "/company-profile", label: "About Us" },
  { to: "/privacy", label: "Privacy Policy" },
  { to: "/sustainability", label: "Our Sustainability Pledge" },
  { to: "/orders/track", label: "Track Order" },
  { to: "/deals", label: "Deals" },
];

/** Set on <html> so a page-level fixed bar (RewardDeliveryBanners' default position) can sit
 *  right below the header instead of guessing a fixed pixel offset — that guess broke as soon as
 *  anything (CelebratoryRewardBanner, the launch banner) added height above the header, since the
 *  header itself is `sticky` and pushes down naturally but the guess never knew that happened.
 *  Falls back to a sane default via `var(--site-header-bottom, ...)` wherever it's read, so
 *  nothing breaks before this effect's first paint. */
const HEADER_BOTTOM_VAR = "--site-header-bottom";

export function SiteHeader({ yearEnd = false }: { yearEnd?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mobileShopOpen, setMobileShopOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchSeed, setSearchSeed] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);

  // Segment -> Category -> Subcategory taxonomy, driving the "Shop" mega-menu
  // (desktop) and the drill-down accordion (mobile) below. Falls back to the
  // legacy flat `categories` list until the admin has set these up.
  // Still fetched here for the mobile drill-down accordion below — the desktop mega-menu now
  // fetches its own copy independently (see ShopMegaMenu), a small deliberate duplication rather
  // than threading this data down as props into a component also used standalone on the homepage.
  const [segments, setSegments] = useState<Segment[]>([]);
  const [taxCategories, setTaxCategories] = useState<TaxCategory[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [mobileOpenSegmentId, setMobileOpenSegmentId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([api.getSegments(), api.getCategories(), api.getSubcategories()])
      .then(([segs, cats, subs]) => {
        if (cancelled) return;
        setSegments(segs);
        setTaxCategories(cats);
        setSubcategories(subs);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const accountRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { itemCount } = useCart();
  const { openEnquiry } = useEnquiry();
  const { pathname } = useLocation();
  // Not where the visitor is paying, already on the enquiry form, or checking an order.
  const showEnquire = !["/checkout", "/contact", "/confirm"].some((p) => pathname.startsWith(p));
  const { isAuthenticated, user, logout } = useAuth();
  const { openLogin } = useAuthModal();

  // Scale + glow on the cart icon whenever the count goes UP, held for several seconds — see
  // useCartBump's own comment for why this outlasts CartAddedSheet's dismissal instead of just
  // flashing at add-time: it's the visual handoff back to "here's where your cart lives" once
  // that sheet is gone, without a toast/modal interrupting the browse flow.
  const cartBump = useCartBump();

  useEffect(() => {
    if (!accountOpen) return;
    const handler = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [accountOpen]);

  // Global keyboard shortcut: ⌘K / Ctrl+K opens search anywhere
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchSeed("");
        setSearchOpen(true);
      } else if (e.key === "/" && !isTyping && !searchOpen) {
        e.preventDefault();
        setSearchSeed("");
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [searchOpen]);

  // Publish the header's real, current bottom edge as a CSS var (see HEADER_BOTTOM_VAR's doc
  // comment). Re-measured on resize and on scroll (rAF-throttled) because the header is `sticky`:
  // before it locks to the top of the viewport its bottom edge moves with the page (it's still
  // sitting below whatever's stacked above it — the launch banner, CelebratoryRewardBanner — in
  // normal flow), and only stabilizes once scrolling has pinned it. A ResizeObserver alone would
  // miss that transition, since the header's own box size isn't what's changing.
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    let rafId: number | null = null;
    const sync = () => {
      rafId = null;
      document.documentElement.style.setProperty(
        HEADER_BOTTOM_VAR,
        `${el.getBoundingClientRect().bottom}px`,
      );
    };
    const scheduleSync = () => {
      if (rafId != null) return;
      rafId = requestAnimationFrame(sync);
    };
    sync();
    const ro = new ResizeObserver(scheduleSync);
    ro.observe(el);
    window.addEventListener("resize", scheduleSync);
    window.addEventListener("scroll", scheduleSync, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", scheduleSync);
      window.removeEventListener("scroll", scheduleSync);
      if (rafId != null) cancelAnimationFrame(rafId);
      document.documentElement.style.removeProperty(HEADER_BOTTOM_VAR);
    };
  }, []);

  const openSearch = (seed = "") => {
    setSearchSeed(seed);
    setSearchOpen(true);
  };

  return (
    <>
      {/* top: 0 would re-dock the header right under the (higher z-index) LaunchBanner once
          scrolled past it — this keeps it docked below the banner instead, matching the padding
          styles.css already reserves for the banner on initial load. */}
      <header
        ref={headerRef}
        className="sticky z-40 border-b border-border/60 bg-background/85 backdrop-blur-md"
        style={{ top: "var(--launch-banner-h, 0px)" }}
      >
        {yearEnd && <YearEndGreeting />}
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-5 py-4 lg:gap-5 lg:px-8">
          <Link
            to="/"
            className="group flex shrink-0 items-center"
            aria-label="Moments Packaging Kenya — Home"
          >
            <span className="relative inline-block">
              <img
                data-moments-logo
                src="/moments-wordmark.png"
                alt="Moments Packaging Kenya logo"
                width={341}
                height={120}
                className="h-9 w-auto sm:h-10 lg:h-11"
              />
              <SantaHat className="h-[58%]" />
            </span>
          </Link>

          {/* Desktop search bar (lg+). Acts as a trigger for the overlay. */}
          <button
            type="button"
            onClick={() => openSearch()}
            className="hidden h-10 flex-1 items-center gap-2 rounded-full border border-border bg-secondary/60 px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-secondary min-[1440px]:flex min-[1440px]:max-w-md"
            aria-label="Search packaging"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 truncate">Search packaging…</span>
            <kbd className="hidden rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground xl:inline">
              ⌘K
            </kbd>
          </button>

          <nav className="ml-auto hidden items-center gap-1 min-[1440px]:flex">
            <ShopMegaMenu
              triggerClassName="inline-flex items-center gap-1 rounded-full px-3 py-2 text-sm font-medium transition-colors lg:px-4"
              triggerActiveClassName="bg-secondary text-foreground"
              triggerInactiveClassName="text-foreground/80 hover:bg-secondary hover:text-foreground"
            />

            {navAfterShop.map((n) => (
              <Link
                key={n.label}
                to={n.to}
                className={`rounded-full px-3 py-2 text-sm font-medium transition-colors lg:px-4 ${
                  n.label === "Deals"
                    ? "text-forest hover:bg-forest/10"
                    : "text-foreground/80 hover:bg-secondary hover:text-foreground"
                }`}
              >
                {n.label}
              </Link>
            ))}

            {showEnquire && (
              <button
                type="button"
                onClick={() => openEnquiry()}
                className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-primary/30 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground lg:px-4"
              >
                <MessageSquareText className="h-4 w-4" aria-hidden="true" /> Enquire
              </button>
            )}

            <div className="ml-2 flex items-center gap-1">
              <Link
                to="/faq"
                className={`${LABELLED_ICON} text-foreground/80 hover:bg-secondary hover:text-foreground`}
              >
                <HelpCircle className="h-5 w-5" />
                Help
              </Link>
              <Link
                to="/cart"
                aria-label={
                  itemCount > 0 ? `Cart, ${itemCount} item${itemCount === 1 ? "" : "s"}` : "Cart"
                }
                className={`${LABELLED_ICON} relative transition-transform duration-500 ${
                  itemCount > 0
                    ? "bg-primary/10 text-primary hover:bg-primary/15"
                    : "text-foreground/80 hover:bg-secondary hover:text-foreground"
                } ${cartBump ? "scale-110" : "scale-100"}`}
              >
                {/* A separate, larger halo behind the icon+badge unit, not a ring on the icon's own
                    40px box — the badge sits outside that box's corner, so a ring hugging the box
                    directly would have its arc cut straight through the badge. */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-[-14px] rounded-full transition-opacity duration-500 ${
                    cartBump
                      ? "opacity-100 ring-4 ring-accent/40"
                      : "opacity-0 ring-4 ring-transparent"
                  }`}
                />
                <span className="relative">
                  <ShoppingCart className="h-5 w-5" />
                  {itemCount > 0 && (
                    <span className="absolute -right-3 -top-2 grid min-w-[18px] h-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground shadow-sm ring-2 ring-background">
                      {itemCount > 99 ? "99+" : itemCount}
                    </span>
                  )}
                </span>
                Cart
              </Link>

              <div ref={accountRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (!isAuthenticated) {
                      openLogin();
                    } else {
                      setAccountOpen((v) => !v);
                    }
                  }}
                  className={`${LABELLED_ICON} text-foreground/80 hover:bg-secondary hover:text-foreground`}
                >
                  <User className="h-5 w-5" />
                  {isAuthenticated ? "Account" : "Sign in"}
                </button>
                {isAuthenticated && accountOpen && (
                  <div className="absolute right-0 top-full z-50 w-56 pt-2">
                    <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-xl ring-1 ring-black/5">
                      <div className="border-b border-border px-4 py-3 font-display text-sm text-foreground">
                        Hi {user?.firstName ?? "there"}
                      </div>
                      <Link
                        to={
                          user?.accountType === "BUSINESS"
                            ? "/account/business"
                            : "/account/merchant"
                        }
                        onClick={() => setAccountOpen(false)}
                        className="block px-4 py-2.5 text-sm text-foreground/80 hover:bg-secondary hover:text-foreground"
                      >
                        {user?.accountType === "BUSINESS"
                          ? "Business Dashboard"
                          : "Rewards Dashboard"}
                      </Link>
                      <Link
                        to="/account/orders"
                        onClick={() => setAccountOpen(false)}
                        className="block px-4 py-2.5 text-sm text-foreground/80 hover:bg-secondary hover:text-foreground"
                      >
                        My Orders
                      </Link>
                      <Link
                        to="/account/profile"
                        onClick={() => setAccountOpen(false)}
                        className="block px-4 py-2.5 text-sm text-foreground/80 hover:bg-secondary hover:text-foreground"
                      >
                        Profile
                      </Link>
                      <Link
                        to="/account/wishlist"
                        onClick={() => setAccountOpen(false)}
                        className="block px-4 py-2.5 text-sm text-foreground/80 hover:bg-secondary hover:text-foreground"
                      >
                        Wishlist
                      </Link>
                      <div className="border-t border-border" />
                      <button
                        type="button"
                        onClick={async () => {
                          setAccountOpen(false);
                          await logout();
                          navigate("/");
                        }}
                        className="block w-full px-4 py-2.5 text-left text-sm font-medium text-accent hover:bg-secondary"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </nav>

          {/* Phone and tablet (up to 1279px): cart + search + menu; the full nav needs the room of a desktop */}
          <div className="ml-auto flex items-center gap-1 min-[1440px]:hidden">
            <button
              type="button"
              onClick={() => openSearch()}
              aria-label="Search packaging"
              className={`${LABELLED_ICON} text-foreground/80 hover:bg-secondary`}
            >
              <Search className="h-5 w-5" />
              Search
            </button>
            <Link
              to="/cart"
              aria-label={
                itemCount > 0 ? `Cart, ${itemCount} item${itemCount === 1 ? "" : "s"}` : "Cart"
              }
              className={`${LABELLED_ICON} relative transition-transform duration-500 ${
                itemCount > 0
                  ? "bg-primary/10 text-primary"
                  : "text-foreground/80 hover:bg-secondary"
              } ${cartBump ? "scale-110" : "scale-100"}`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-[-10px] rounded-full transition-opacity duration-500 ${
                  cartBump
                    ? "opacity-100 ring-4 ring-accent/40"
                    : "opacity-0 ring-4 ring-transparent"
                }`}
              />
              <span className="relative">
                <ShoppingCart className="h-5 w-5" />
                {itemCount > 0 && (
                  <span className="absolute -right-3 -top-2 grid min-w-[18px] h-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground shadow-sm ring-2 ring-background">
                    {itemCount > 99 ? "99+" : itemCount}
                  </span>
                )}
              </span>
              Cart
            </Link>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              className={`${LABELLED_ICON} text-foreground/80 hover:bg-secondary`}
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              {open ? "Close" : "Menu"}
            </button>
          </div>
        </div>

        {open && (
          <div className="border-t border-border bg-background min-[1440px]:hidden">
            <div className="flex flex-col px-5 py-3">
              {showEnquire && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openEnquiry();
                  }}
                  className="mb-2 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-primary/30 px-4 text-sm font-semibold text-primary"
                >
                  <MessageSquareText className="h-4 w-4" aria-hidden="true" /> Enquire
                </button>
              )}
              <div>
                <div className="flex items-center">
                  <Link
                    to="/products"
                    onClick={() => setOpen(false)}
                    className="flex-1 rounded-md px-3 py-3 text-sm font-medium text-foreground/80 hover:bg-secondary"
                  >
                    Shop
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileShopOpen((v) => !v)}
                    aria-expanded={mobileShopOpen}
                    className="inline-flex h-10 items-center gap-1 rounded-md px-3 text-sm font-medium text-foreground/70 hover:bg-secondary"
                  >
                    {mobileShopOpen ? "Hide categories" : "Categories"}
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${mobileShopOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                </div>
                {mobileShopOpen && (
                  <div className="ml-3 border-l border-border pl-3">
                    <Link
                      to="/products"
                      onClick={() => setOpen(false)}
                      className="block rounded-md px-3 py-2.5 text-sm text-foreground/70 hover:bg-secondary"
                    >
                      All products
                    </Link>
                    {segments.length > 0
                      ? // Same drill-in-place accordion as the products page's
                        // "Browse by category" panel: tap a segment to expand its
                        // categories/subcategories right below it, tap a
                        // subcategory to navigate there and close the menu.
                        segments.map((seg) => {
                          const segCategories = taxCategories.filter((c) => c.segmentId === seg.id);
                          const isSegOpen = mobileOpenSegmentId === seg.id;
                          return (
                            <div key={seg.id}>
                              <button
                                type="button"
                                onClick={() =>
                                  setMobileOpenSegmentId((prev) =>
                                    prev === seg.id ? null : seg.id,
                                  )
                                }
                                className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left text-sm text-foreground/70 hover:bg-secondary"
                              >
                                {seg.name}
                                <ChevronDown
                                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${isSegOpen ? "rotate-180" : ""}`}
                                />
                              </button>
                              {isSegOpen && segCategories.length > 0 && (
                                <div className="ml-3 border-l border-border pl-3">
                                  {segCategories.map((cat) => {
                                    const catSubs = subcategories.filter(
                                      (s) => s.categoryId === cat.id,
                                    );
                                    if (catSubs.length === 0) return null;
                                    return (
                                      <div key={cat.id} className="py-1">
                                        <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-foreground/50">
                                          {cat.name}
                                        </p>
                                        {catSubs.map((sub) => (
                                          <Link
                                            key={sub.id}
                                            to={`/products?subcategoryId=${sub.id}`}
                                            onClick={() => setOpen(false)}
                                            className="block rounded-md px-3 py-2 text-sm text-foreground/70 hover:bg-secondary"
                                          >
                                            {sub.name}
                                          </Link>
                                        ))}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })
                      : categories.map((c) => (
                          <Link
                            key={c.slug}
                            to={`/products?category=${c.slug}`}
                            onClick={() => setOpen(false)}
                            className="block rounded-md px-3 py-2.5 text-sm text-foreground/70 hover:bg-secondary"
                          >
                            {c.name}
                          </Link>
                        ))}
                  </div>
                )}
              </div>

              {navAfterShop.map((n) => (
                <Link
                  key={n.label}
                  to={n.to}
                  onClick={() => setOpen(false)}
                  className={`rounded-md px-3 py-3 text-sm font-medium hover:bg-secondary ${
                    n.label === "Deals" ? "text-forest" : "text-foreground/80"
                  }`}
                >
                  {n.label}
                </Link>
              ))}
              <Link
                to="/faq"
                onClick={() => setOpen(false)}
                className="rounded-md px-3 py-3 text-sm font-medium text-foreground/80 hover:bg-secondary"
              >
                Help / FAQ
              </Link>

              {isAuthenticated ? (
                <div className="mt-2 border-t border-border pt-2">
                  <p className="px-3 py-1.5 text-xs text-muted-foreground">
                    Hi {user?.firstName ?? "there"}
                  </p>
                  <Link
                    to={
                      user?.accountType === "BUSINESS" ? "/account/business" : "/account/merchant"
                    }
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-3 py-2.5 text-sm text-foreground/80 hover:bg-secondary"
                  >
                    {user?.accountType === "BUSINESS" ? "Business Dashboard" : "Rewards Dashboard"}
                  </Link>
                  <Link
                    to="/account/orders"
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-3 py-2.5 text-sm text-foreground/80 hover:bg-secondary"
                  >
                    My Orders
                  </Link>
                  <Link
                    to="/account/profile"
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-3 py-2.5 text-sm text-foreground/80 hover:bg-secondary"
                  >
                    Profile
                  </Link>
                  <Link
                    to="/account/wishlist"
                    onClick={() => setOpen(false)}
                    className="block rounded-md px-3 py-2.5 text-sm text-foreground/80 hover:bg-secondary"
                  >
                    Wishlist
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      setOpen(false);
                      await logout();
                      navigate("/");
                    }}
                    className="block w-full rounded-md px-3 py-2.5 text-left text-sm font-medium text-accent hover:bg-secondary"
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openLogin();
                  }}
                  className="mt-2 inline-flex items-center gap-2 rounded-md border border-border px-3 py-3 text-sm text-foreground/80 hover:bg-secondary"
                >
                  <User className="h-4 w-4" /> Sign in
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <SearchCommand
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        initialQuery={searchSeed}
      />
    </>
  );
}
