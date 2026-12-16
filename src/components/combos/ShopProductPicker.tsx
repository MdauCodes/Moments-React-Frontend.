import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { api, type Category } from "@/services/api";
import type { Product } from "@/data/products";
import { ksh } from "@/lib/comboSaving";
import { sizedImage } from "@/lib/cloudinaryImage";
import { LoadingImg } from "@/components/combos/LoadingImg";

/** The picture the shop list uses (primaryImageUrl), else image. */
export const productPicture = (p: Product): string | null =>
  (p as Product & { primaryImageUrl?: string }).primaryImageUrl || p.image || null;

/**
 * Any shop product can go into an editable combo (owner, 12 Dec 2026): search, browse a short list, or pick a category.
 * Compact rows: picture, name, price, Add. The store checks the product and the profit floor when the combo is priced.
 */
export function ShopProductPicker({
  onAdd,
  inCombo,
}: {
  onAdd: (p: Product) => void;
  inCombo: ReadonlySet<string>;
}) {
  const [q, setQ] = useState("");
  const [cats, setCats] = useState<Category[]>([]);
  const [cat, setCat] = useState<string | null>(null);
  const [list, setList] = useState<Product[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let off = false;
    api
      .getCategories()
      .then((c) => {
        if (!off) setCats(c ?? []);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, []);

  useEffect(() => {
    let off = false;
    const term = q.trim();
    setError(false);
    const t = setTimeout(
      () => {
        const load =
          term.length >= 2
            ? api.searchProducts(term, 30)
            : cat
              ? api.getProducts({ categoryId: [cat], size: 30 })
              : api.getDiversifiedProducts({ size: 30 });
        load
          .then((ps) => {
            if (!off) setList(ps.filter((p) => (p.basePrice ?? 0) > 0));
          })
          .catch(() => {
            if (!off) {
              setList([]);
              setError(true);
            }
          });
      },
      term.length >= 2 ? 300 : 0,
    );
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [q, cat]);

  const chip = (on: boolean) =>
    `inline-flex min-h-[44px] shrink-0 items-center rounded-full border px-3 py-1 text-xs font-medium ${on ? "border-[#174d33] bg-[#174d33] text-white" : "border-[#cfe0d5] bg-white"}`;

  return (
    <div data-testid="shop-picker">
      <h3 className="text-sm font-semibold text-muted-foreground">Add any product from the shop</h3>
      <label className="mt-2 flex items-center gap-2 rounded-full border border-border bg-white px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products"
          aria-label="Search products"
          className="w-full bg-transparent text-sm outline-none"
        />
      </label>
      {cats.length > 0 && q.trim().length < 2 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Categories">
          <button type="button" className={chip(cat === null)} onClick={() => setCat(null)}>
            All
          </button>
          {cats.map((c) => (
            <button
              key={c.id}
              type="button"
              className={chip(cat === c.id)}
              onClick={() => setCat(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
      {list === null && <p className="mt-3 text-sm text-muted-foreground">Loading products…</p>}
      {error && (
        <p className="mt-3 text-sm text-muted-foreground">Could not load products. Try again.</p>
      )}
      {list !== null && !error && list.length === 0 && (
        <p className="mt-3 text-sm text-muted-foreground">No products found.</p>
      )}
      <ul className="mt-2 max-h-[45vh] space-y-1.5 overflow-y-auto">
        {(list ?? []).map((p) => (
          <li
            key={p.id}
            className="flex items-center gap-2.5 rounded-xl bg-white p-2"
            data-testid="shop-choice"
          >
            {productPicture(p) ? (
              <LoadingImg
                {...sizedImage(productPicture(p) as string, "40px", 120)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-10 w-10 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-lg bg-[#e8e4da]" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium leading-tight">{p.name}</p>
              <p className="text-xs text-muted-foreground">{ksh(p.basePrice)}</p>
            </div>
            <button
              type="button"
              onClick={() => onAdd(p)}
              aria-label={`Add ${p.name}`}
              className="relative shrink-0 rounded-full border border-[#174d33] px-3 py-1 text-xs font-semibold text-[#174d33] before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-[''] hover:bg-[#e8f1ea]"
            >
              {inCombo.has(p.id) ? "Add more" : "Add"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
