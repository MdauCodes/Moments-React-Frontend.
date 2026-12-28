import { Link, useLocation, useNavigate } from "react-router-dom";

import { useLayoutEffect, useRef, useState } from "react";
import {
  Heart,
  Home,
  LayoutGrid,
  MessageCircle,
  MoreHorizontal,
  ShoppingCart,
  Truck,
  User,
  Building2,
  ShieldCheck,
  Leaf,
  Percent,
  HelpCircle,
  Phone,
  Package,
  Type,
} from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useCartBump } from "@/hooks/useCartBump";
import { useAuth } from "@/contexts/AuthContext";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { randomWhatsAppNumber } from "@/data/products";
import { Sheet, SheetContent } from "@/components/ui/sheet";

/** Set on <html> so CartAddedSheet (a fixed mobile element of its own) can sit just above this bar
 *  instead of overlapping it — this nav is `fixed bottom-0`, and without this var the two fixed
 *  elements would stack directly on top of each other on mobile. */
const BOTTOM_NAV_HEIGHT_VAR = "--bottom-nav-height";

/**
 * Persistent mobile tab bar (app-style). Replaces the old floating
 * hamburger menu so mobile navigation feels like a native shopping app
 * instead of a stack of separate floating buttons.
 *
 * "More" bundles the lower-frequency destinations (track order, account, wishlist,
 * live chat, text size) into one sheet, so Combos can have its own primary tab.
 */
export function BottomNav() {
  const location = useLocation();
  const navigate = useNavigate();
  const { itemCount } = useCart();
  const cartBump = useCartBump();
  const { isAuthenticated } = useAuth();
  const { whatsappNumber } = useSiteConfig();
  const [moreOpen, setMoreOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  // "Text size" opens its own panel: ask for it only after the sheet has gone and let go of focus.
  const textSizeAsked = useRef(false);

  useLayoutEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const sync = () => {
      document.documentElement.style.setProperty(BOTTOM_NAV_HEIGHT_VAR, `${el.getBoundingClientRect().height}px`);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty(BOTTOM_NAV_HEIGHT_VAR);
    };
  }, []);

  const isActive = (path: string) =>
    path === "/" ? location.pathname === "/" : location.pathname.startsWith(path);

  const moreIsActive = isActive("/orders/track") || (isActive("/account") && !isActive("/account/orders"));
  const combosActive = location.pathname === "/combos" || location.pathname.startsWith("/combos/");

  const chatHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
        "Hi Moments Packaging, I'd like to enquire about your packaging.",
      )}`
    : null;

  // The WhatsApp tab is always there: without a shop setting it uses one of our two lines, picked once per visit.
  const [fallbackNumber] = useState(randomWhatsAppNumber);
  const tabHref =
    chatHref ??
    `https://wa.me/${fallbackNumber}?text=${encodeURIComponent(
      "Hi Moments Packaging, I'd like to enquire about your packaging.",
    )}`;

  const goToAccount = () => {
    setMoreOpen(false);
    navigate(isAuthenticated ? "/account/dashboard" : "/account/login");
  };
  const goToWishlist = () => {
    setMoreOpen(false);
    navigate(isAuthenticated ? "/account/wishlist" : "/account/login");
  };

  return (
    <>
      <nav
        ref={navRef}
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-border bg-background/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <Link
          to="/"
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
            isActive("/") ? "text-[var(--forest-bright)]" : "text-muted-foreground"
          }`}
        >
          <Home className="h-5 w-5" strokeWidth={isActive("/") ? 2.25 : 1.75} />
          Home
        </Link>

        <Link
          to="/products"
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
            isActive("/products") ? "text-[var(--forest-bright)]" : "text-muted-foreground"
          }`}
        >
          <LayoutGrid className="h-5 w-5" strokeWidth={isActive("/products") ? 2.25 : 1.75} />
          Shop
        </Link>

        <Link
          to="/combos"
          aria-current={combosActive ? "page" : undefined}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
            combosActive ? "text-[var(--forest-bright)]" : "text-muted-foreground"
          }`}
        >
          <Package className="h-5 w-5" strokeWidth={combosActive ? 2.25 : 1.75} />
          Combos
        </Link>

        <Link
          to="/cart"
          className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
            isActive("/cart") ? "text-[var(--forest-bright)]" : "text-muted-foreground"
          }`}
        >
          <span
            className={`relative inline-flex rounded-full transition-all duration-500 ${
              cartBump ? "scale-110 ring-4 ring-accent/40" : "scale-100 ring-4 ring-transparent"
            }`}
          >
            <ShoppingCart className="h-5 w-5" strokeWidth={isActive("/cart") ? 2.25 : 1.75} />
            {itemCount > 0 && (
              <span className="absolute -right-2 -top-1.5 grid min-w-[16px] h-4 place-items-center rounded-full bg-accent px-1 text-[9px] font-semibold text-accent-foreground">
                {itemCount > 99 ? "99+" : itemCount}
              </span>
            )}
          </span>
          Cart
        </Link>

        <a
          href={tabHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with us on WhatsApp"
          className="flex flex-1 flex-col items-center justify-center gap-0.5 whitespace-nowrap py-2 text-[11px] font-medium text-muted-foreground"
        >
          <svg viewBox="0 0 32 32" className="h-5 w-5 fill-[#25D366]" aria-hidden="true">
            <path d="M16.003 3C9.374 3 4 8.373 4 14.999c0 2.317.65 4.487 1.776 6.345L4 29l7.86-1.747a11.95 11.95 0 0 0 4.143.74h.005C22.633 27.993 28 22.62 28 15.994 28 8.373 22.625 3 16.003 3zm0 21.78h-.004a9.81 9.81 0 0 1-3.998-.873l-.286-.13-4.665 1.038 1.06-4.55-.187-.296a9.79 9.79 0 0 1-1.503-5.18c0-5.41 4.404-9.812 9.819-9.812 2.622 0 5.085 1.022 6.937 2.875a9.74 9.74 0 0 1 2.873 6.943c-.003 5.41-4.408 9.811-9.823 9.811z" />
            <path d="M21.4 17.55c-.295-.148-1.745-.86-2.014-.957-.27-.099-.467-.148-.664.148-.197.296-.762.957-.934 1.154-.172.197-.345.222-.64.074-.295-.148-1.246-.459-2.373-1.464-.877-.782-1.47-1.748-1.642-2.044-.172-.296-.018-.456.13-.604.133-.132.295-.345.443-.518.148-.172.197-.295.295-.493.099-.197.05-.37-.025-.518-.074-.148-.664-1.6-.91-2.193-.24-.575-.484-.497-.664-.506l-.566-.01c-.197 0-.518.074-.79.37-.27.295-1.034 1.01-1.034 2.46 0 1.45 1.058 2.852 1.206 3.05.148.197 2.083 3.182 5.05 4.46.706.305 1.256.487 1.685.624.708.225 1.353.193 1.862.118.568-.085 1.745-.713 1.992-1.402.246-.69.246-1.28.172-1.402-.074-.123-.27-.197-.566-.345z" />
          </svg>
          WhatsApp
        </a>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
            moreOpen || moreIsActive ? "text-[var(--forest-bright)]" : "text-muted-foreground"
          }`}
        >
          <MoreHorizontal className="h-5 w-5" strokeWidth={moreOpen || moreIsActive ? 2.25 : 1.75} />
          More
        </button>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[90vh] overflow-y-auto rounded-t-2xl bg-background p-0 md:hidden"
          onCloseAutoFocus={(e) => {
            if (!textSizeAsked.current) return;
            textSizeAsked.current = false;
            e.preventDefault();
            window.dispatchEvent(new Event("mpk:open-text-size"));
          }}
        >
          <div className="border-b border-border px-5 py-4">
            <h2 className="font-display text-lg text-foreground">More</h2>
          </div>
          <div className="flex flex-col divide-y divide-border">
            <Link
              to="/orders/track"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <Truck className="h-5 w-5 text-muted-foreground" />
              Track order
            </Link>
            <button
              type="button"
              onClick={goToAccount}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <User className="h-5 w-5 text-muted-foreground" />
              {isAuthenticated ? "My account" : "Sign in"}
            </button>
            <button
              type="button"
              onClick={goToWishlist}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <Heart className="h-5 w-5 text-muted-foreground" />
              Wishlist
            </button>
            {chatHref && (
              <a
                href={chatHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMoreOpen(false)}
                className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
              >
                <MessageCircle className="h-5 w-5 text-muted-foreground" />
                Live chat
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                textSizeAsked.current = true;
                setMoreOpen(false);
              }}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <Type className="h-5 w-5 text-muted-foreground" />
              Text size
            </button>
          </div>
          {/* Same company/legal links the desktop header shows inline — mobile only ever had
              account/wishlist/chat here, so About Us, Privacy Policy, etc. were unreachable
              from the mobile nav at all. */}
          <div className="flex flex-col divide-y divide-border border-t border-border">
            <Link
              to="/company-profile"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <Building2 className="h-5 w-5 text-muted-foreground" />
              About Us
            </Link>
            <Link
              to="/privacy"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <ShieldCheck className="h-5 w-5 text-muted-foreground" />
              Privacy Policy
            </Link>
            <Link
              to="/sustainability"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <Leaf className="h-5 w-5 text-muted-foreground" />
              Our Sustainability Pledge
            </Link>
            <Link
              to="/products?deals=true"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <Percent className="h-5 w-5 text-muted-foreground" />
              Deals
            </Link>
            <Link
              to="/faq"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <HelpCircle className="h-5 w-5 text-muted-foreground" />
              FAQ
            </Link>
            <Link
              to="/contact"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-5 py-4 text-left text-sm font-medium text-foreground"
            >
              <Phone className="h-5 w-5 text-muted-foreground" />
              Contact Us
            </Link>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
