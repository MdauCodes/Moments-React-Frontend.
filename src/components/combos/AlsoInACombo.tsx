import { NewPill } from "@/components/combos/NewPill";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { comboApi } from "@/services/comboApi";
import { combosWithProduct, kesPlain, type ComboCard } from "@/lib/combos";

/** "Also in a combo": the live combos that hold this product, shown on its product page. Nothing at all when there are none. */
export function AlsoInACombo({ productId, productSlug }: { productId: string; productSlug?: string | null }) {
  const [cards, setCards] = useState<ComboCard[]>([]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => comboApi.list()).then((all) => { if (!cancelled) setCards(combosWithProduct(all, productId, productSlug)); }).catch(() => { if (!cancelled) setCards([]); });
    return () => { cancelled = true; };
  }, [productId, productSlug]);

  if (cards.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-5 pb-10 lg:px-8" aria-labelledby="also-in-combo-title" data-testid="also-in-combo">
      <h2 id="also-in-combo-title" className="font-display text-2xl text-foreground">Also in a combo</h2>
      <p className="mt-1 text-sm text-muted-foreground">Buy this with other products and pay less.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <li key={c.id} className="flex flex-col gap-2 rounded-2xl border border-[#d8e4db] bg-white p-4" data-testid="also-combo-card">
            <NewPill since={c.newSince} className="self-start" />
            <p className="font-display text-lg font-semibold leading-tight">{c.name}</p>
            <p className="flex flex-wrap items-baseline gap-x-3 text-sm">
              {c.price != null && <span className="font-semibold">{kesPlain(c.price)}</span>}
              {c.saving != null && c.saving > 0 && <span className="font-semibold text-[#9b3a22]">Save {kesPlain(c.saving).replace("KES", "Ksh")}</span>}
            </p>
            <Link to={`/combos/${c.slug}`} className="mt-1 inline-flex items-center justify-center rounded-full bg-[#1f6b45] px-5 py-2.5 text-sm font-bold text-white hover:brightness-110">See the combo</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
