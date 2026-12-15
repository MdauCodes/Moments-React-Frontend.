import { useEffect, useState } from "react";
import { ProductCard } from "@/components/ProductCard";
import { ConfiguratorModal } from "@/components/ConfiguratorModal";
import { CardRail, RAIL_ITEM_PRODUCT } from "@/components/combos/CardRail";
import { RailSkeleton } from "@/components/combos/ComboSkeletons";
import type { Product } from "@/data/products";
import { api } from "@/services/api";
import { relatedProducts, type ComboItemPreview } from "@/lib/combos";

/** Under a combo: one row of shop product cards, the combo's own products first, then products like them. */
export function RelatedProducts({ items }: { items: ComboItemPreview[] }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [configuring, setConfiguring] = useState<Product | null>(null);
  const [preTier, setPreTier] = useState<string | null>(null);
  const key = items.map((i) => `${i.productId ?? ""}:${i.productSlug ?? ""}`).join("|");

  useEffect(() => {
    let cancelled = false;
    const wanted = items.filter((i) => i.productSlug && i.productId).slice(0, 8);
    (async () => {
      // Only keep the real product: an id that matches the combo's line (never a stand-in).
      const own = (await Promise.all(wanted.map((i) => api.getProductBySlug(i.productSlug!).catch(() => null))))
        .filter((p, n): p is Product => !!p && p.id === wanted[n].productId);
      const subs = [...new Set(own.map((p) => p.subcategoryId).filter((s): s is string => !!s))];
      const similar = subs.length > 0 ? await api.getProducts({ subcategoryId: subs, size: 24 }).catch(() => [] as Product[]) : [];
      if (!cancelled) setProducts(relatedProducts(own, similar, 8));
    })().catch(() => { if (!cancelled) setProducts([]); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (items.length === 0 || products?.length === 0) return null;
  return (
    <section aria-labelledby="related-products-title" data-testid="related-products">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <h2 id="related-products-title" className="font-display text-xl font-semibold sm:text-2xl">Products in this combo, and more like them</h2>
        <p className="mt-1 text-sm text-muted-foreground">Buy one on its own, or add more of what you use most.</p>
        {!products ? <RailSkeleton words="Loading products…" products /> : <CardRail label="products like these" testId="related-products-row">
          {products.map((p) => (
            <li key={p.id} className={RAIL_ITEM_PRODUCT} data-testid="related-product">
              <div className="grid w-full"><ProductCard product={p} onConfigure={(x, tier) => { setPreTier(tier ?? null); setConfiguring(x); }} /></div>
            </li>
          ))}
        </CardRail>}
      </div>
      {products && <ConfiguratorModal product={configuring} preSelectedTierId={preTier} onClose={() => setConfiguring(null)} />}
    </section>
  );
}
