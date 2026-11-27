import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, UtensilsCrossed } from "lucide-react";
import { SiteLayout } from "@/components/SiteLayout";
import { applyRobots } from "@/hooks/useSeo";

/**
 * Shown on every /restaurant address while RESTAURANT_PORTAL_ENABLED is off (see siteFeatures.ts).
 * Restaurants can still buy from the shop or ask for a quote in the meantime.
 */
export default function RestaurantComingSoonPage() {
  useEffect(() => {
    applyRobots(true);
    document.title = "Restaurant accounts, coming soon — Moments Packaging Kenya";
  }, []);

  return (
    <SiteLayout>
      <section className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center sm:py-28">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent/10">
          <UtensilsCrossed className="h-7 w-7 text-accent" aria-hidden="true" />
        </span>
        <p className="mt-6 text-sm font-semibold uppercase tracking-wide text-accent">Coming soon</p>
        <h1 className="mt-2 font-display text-3xl sm:text-4xl">Restaurant accounts</h1>
        <p className="mt-4 text-base text-muted-foreground">
          We are improving our restaurant accounts: your own catalogue and prices, purchase orders
          your team can send for approval, and monthly statements. They will open here soon.
        </p>
        <p className="mt-3 text-base text-muted-foreground">
          In the meantime you can order everything from our shop, or ask us for a quote on bulk and
          regular orders.
        </p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link
            to="/products"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Shop now <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to="/enterprise-quote"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-border px-6 text-sm font-semibold hover:bg-secondary"
          >
            Ask for a quote
          </Link>
        </div>
      </section>
    </SiteLayout>
  );
}
