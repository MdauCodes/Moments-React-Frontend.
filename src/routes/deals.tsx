import { useEffect, useState } from "react";
import { SiteLayout } from "@/components/SiteLayout";
import { ProductCardSkeleton } from "@/components/ProductCardSkeleton";
import { ProductCard } from "@/components/ProductCard";
import { ConfiguratorModal } from "@/components/ConfiguratorModal";
import { api } from "@/services/api";
import type { Product } from "@/data/products";
import { Link } from "react-router-dom";
import { ComboBannerRail } from "@/components/combos/ComboBannerRail";
import { comboApi } from "@/services/comboApi";
import type { ComboCard } from "@/lib/combos";

/**
 * Genuine markdowns (Product.isDiscount) mixed with cosmetic slow-mover picks (dealType COSMETIC
 * from the backend) — api.getDeals() already display-augments the cosmetic ones with a synthetic
 * "was" price for ProductCard to render, so this page just renders the combined list like any
 * other product grid. No filters/search here by design — this is a curated "worth a look" page,
 * not another cut of the full catalogue.
 */
function DealsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [configuring, setConfiguring] = useState<Product | null>(null);
  const [preTier, setPreTier] = useState<string | null>(null);
  // Combos sit first. A store without combos (or a failed call) just leaves the section out.
  const [combos, setCombos] = useState<ComboCard[] | null>(null);

  useEffect(() => { document.title = "Deals — Moments Packaging Kenya"; }, []);

  useEffect(() => {
    let cancelled = false;
    api.getDeals()
      .then((data) => { if (!cancelled) setProducts(data); })
      .catch(() => { if (!cancelled) setProducts([]); });
    comboApi.list()
      .then((data) => { if (!cancelled) setCombos(data); })
      .catch(() => { if (!cancelled) setCombos([]); });
    return () => { cancelled = true; };
  }, []);

  const handleConfigure = (p: Product, tierId?: string) => {
    setPreTier(tierId ?? null);
    setConfiguring(p);
  };

  return (
    <SiteLayout>
      <div className="mx-auto max-w-7xl px-5 py-10 sm:py-14 lg:px-8">
        <p className="text-[11px] uppercase tracking-[0.25em] text-accent-ink">Save today</p>
        <h1 className="mt-2 font-display text-3xl font-medium text-foreground sm:text-4xl">Deals</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          A mix of real markdowns and picks we're nudging you toward — every price shown is
          exactly what you'll pay at checkout. Stock-based, not a countdown — once it's gone,
          it's gone.
        </p>

        {combos === null ? (
          <div className="mt-8 h-72 animate-pulse rounded-3xl bg-secondary" aria-hidden="true" />
        ) : combos.length > 0 ? (
          <section id="combos" aria-labelledby="combo-deals-title" className="mt-8 scroll-mt-24">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <h2 id="combo-deals-title" className="font-display text-2xl font-semibold text-foreground sm:text-3xl">Combo deals</h2>
                <p className="mt-1 text-sm text-muted-foreground">Ready-made sets for your kind of business, cheaper together.</p>
              </div>
              <Link to="/combos" className="shrink-0 text-sm font-semibold text-accent-ink underline underline-offset-4">All combos</Link>
            </div>
            <ComboBannerRail cards={combos} label="Combo deals" />
          </section>
        ) : null}

        {combos && combos.length > 0 && <h2 className="mt-12 font-display text-2xl font-semibold text-foreground">More deals</h2>}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
          {products === null ? (
            Array.from({ length: 8 }).map((_, i) => <ProductCardSkeleton key={i} />)
          ) : products.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-border p-16 text-center">
              <h3 className="font-display text-xl text-foreground">No deals right now</h3>
              <p className="mt-2 text-sm text-muted-foreground">Check back soon — this page refreshes regularly.</p>
            </div>
          ) : (
            products.map((p) => <ProductCard key={p.id} product={p} onConfigure={handleConfigure} emphasizeDeal />)
          )}
        </div>
      </div>

      <ConfiguratorModal product={configuring} preSelectedTierId={preTier} onClose={() => setConfiguring(null)} />
    </SiteLayout>
  );
}

export default DealsPage;
