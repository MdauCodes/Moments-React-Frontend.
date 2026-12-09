import { useEffect, useState } from "react";
import { adminResources, type ProductDto } from "@/services/adminResources";
import { adminComboApi, type ProductTier } from "@/services/adminComboApi";
import { packLabel, type PickedProduct } from "@/lib/combos";

interface Props {
  label: string;
  /** Ask which pack the product is sold in (a product with packs). Off for the never-discounted list. */
  withPack?: boolean;
  onPick: (p: PickedProduct) => void | Promise<void>;
}

/** The search's stock for the badge shown as the product is added. */
const stockOf = (p: ProductDto) => ({ stockStatus: p.stockStatus ?? null, stockCount: p.stockCount ?? p.stock ?? null, lowStockThreshold: p.lowStockThreshold ?? null });

/** Search products by name, then (optionally) choose the pack. */
export function ProductPicker({ label, withPack, onPick }: Props) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ProductDto[]>([]);
  const [chosen, setChosen] = useState<{ product: ProductDto; tiers: ProductTier[] } | null>(null);
  // The pack is picked by its size (packQuantity): "1" is a single unit.
  const [packQty, setPackQty] = useState("1");

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    let cancelled = false;
    const t = setTimeout(() => {
      adminResources.products.list({ q: term, page: 0, size: 8 }).then((r) => !cancelled && setResults(r.rows)).catch(() => !cancelled && setResults([]));
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);

  async function choose(p: ProductDto) {
    if (!withPack) {
      await onPick({ productId: p.id, productName: p.name, packQuantity: 1, packName: null, stock: stockOf(p) });
      setQ(""); setResults([]);
      return;
    }
    let tiers: ProductTier[] = [];
    try { tiers = await adminComboApi.productTiers(p.id); } catch { tiers = []; }
    setChosen({ product: p, tiers });
    setPackQty(String(tiers[0]?.quantity ?? 1));
    setResults([]);
  }

  async function confirm() {
    if (!chosen) return;
    const qty = Number(packQty) || 1;
    const tier = qty > 1 ? chosen.tiers.find((t) => t.quantity === qty) ?? null : null;
    await onPick({ productId: chosen.product.id, productName: chosen.product.name, packQuantity: qty, packName: tier ? tier.collectionName : null, stock: stockOf(chosen.product) });
    setChosen(null); setQ("");
  }

  return (
    <div>
      <label className="admin-label">{label}</label>
      {chosen ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 13 }}>{chosen.product.name}</strong>
          <select className="admin-select" style={{ width: "auto" }} value={packQty} onChange={(e) => setPackQty(e.target.value)} aria-label="Pack">
            {chosen.tiers.filter((t) => t.quantity > 1).map((t) => <option key={t.id} value={String(t.quantity)}>{packLabel(t.collectionName, t.quantity)}</option>)}
            <option value="1">Single unit</option>
          </select>
          <button type="button" className="admin-btn admin-btn-primary" onClick={() => void confirm()}>Use</button>
          <button type="button" className="admin-btn admin-btn-ghost" onClick={() => setChosen(null)}>Cancel</button>
        </div>
      ) : (
        <>
          <input className="admin-input" style={{ marginTop: 6 }} placeholder="Type 2 letters of a product" value={q} onChange={(e) => setQ(e.target.value)} />
          {results.length > 0 && (
            <ul className="admin-panel" style={{ marginTop: 4, maxHeight: 220, overflow: "auto" }}>
              {results.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => void choose(p)} style={{ width: "100%", textAlign: "left", padding: "8px 10px", background: "transparent", border: 0, cursor: "pointer", color: "inherit" }}>
                    {p.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
