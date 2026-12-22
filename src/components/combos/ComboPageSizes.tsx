import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useComboList } from "@/hooks/useComboList";
import { groupFamilies, sizeLabel } from "@/lib/comboFamilies";
import { ksh } from "@/lib/comboSaving";

/** The other sizes of this combo's family, with prices. Nothing when there is only one size (or the list did not load). */
export function ComboPageSizes({ slug }: { slug: string }) {
  const { cards } = useComboList();
  const members = useMemo(() => groupFamilies(cards ?? []).find((f) => f.members.some((m) => m.slug === slug))?.members ?? [], [cards, slug]);
  if (members.length < 2) return null;
  return (
    <div className="mt-6" data-testid="other-sizes">
      <h2 className="font-display text-lg">Other sizes</h2>
      <ul className="mt-2 flex gap-2">
        {members.map((m) => {
          const on = m.slug === slug;
          const price = m.price ?? m.fromValue ?? m.startingNormalTotal ?? null;
          return (
            <li key={m.id} className="min-w-0 flex-1">
              <Link to={`/combos/${m.slug}`} aria-current={on ? "page" : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl border px-1 py-2 text-center ${on ? "border-forest bg-forest text-white" : "border-[#e2d8c3] bg-white text-forest hover:bg-secondary"}`}>
                <span className="max-w-full break-words text-sm font-semibold">{sizeLabel(m)}</span>
                {price != null && <span className="max-w-full text-xs">{ksh(price)}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
