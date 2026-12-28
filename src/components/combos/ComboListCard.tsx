import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeftRight, MessageCircle, Truck } from "lucide-react";
import { savingText, ksh } from "@/lib/comboSaving";
import { swapHeadline } from "@/lib/comboSwapRules";
import { FamilySizeSwitch } from "@/components/combos/FamilySizeSwitch";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { qualifiesFreeDelivery, sizeLabel, whatsappAskHref } from "@/lib/comboFamilies";
import { aboutAttr } from "@/lib/tapContext";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { NewPill } from "@/components/combos/NewPill";
import { ComboNamesLine } from "@/components/combos/ComboNamesLine";
import { forKindText, type ComboCard } from "@/lib/combos";

/** A combo in the Combos page: picture, tag, saving sticker, words, price, button. The price and button sit at the
 *  bottom, so cards side by side line up whatever their words; the picture never grows past its 4:3 box. */
export function ComboListCard({ card, siblings, className = "" }: { card: ComboCard; siblings?: ComboCard[]; className?: string }) {
  // With siblings (the other sizes of the same family) the card gets a size switch; `card` is the size shown first.
  const members = siblings && siblings.length > 1 ? siblings : [card];
  const [pickedId, setPickedId] = useState(card.id);
  const c = members.find((m) => m.id === pickedId) ?? card;
  const { whatsappNumber } = useSiteConfig();
  const items = c.itemsPreview ?? [];
  const forKind = forKindText(c.kind);
  const pct = c.percent && c.percent > 0 ? Math.round(c.percent) : 0;
  const swaps = swapHeadline(c.swapBrands, c.swapSlots);
  const saving = c.price != null ? savingText({ price: c.price, saving: c.saving, percent: c.percent }) : null;
  return (
    <article aria-label={c.name} className={`flex flex-col overflow-hidden rounded-3xl border border-[#d8e4db] bg-white shadow-sm ${className}`}>
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#e8e4da]">
        <div className="absolute inset-0"><ComboPicture card={c} items={items} sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw" /></div>
        <span className="absolute left-3 top-3 rounded-full bg-[#174d33] px-3 py-1 text-xs font-bold text-white">Combo</span>
        <NewPill since={c.newSince} className="absolute left-3 top-12" />
        {pct > 0 && (
          <span className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#9b3a22] text-sm font-bold text-white shadow-md" data-testid="combo-sticker">-{pct}%</span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        {forKind && <p className="text-sm text-[#1f6b45]">{forKind}</p>}
        <h3 className="line-clamp-2 font-display text-xl font-semibold leading-tight"><Link to={`/combos/${c.slug}`} className="hover:underline">{c.name}</Link></h3>
        <p className="text-sm text-muted-foreground">{items.length > 0 ? `${items.length} products · ` : ""}{sizeLabel(c)}</p>
        <FamilySizeSwitch members={members} selectedId={c.id} onSelect={(m) => setPickedId(m.id)} className="my-1.5" />
        <ComboNamesLine items={items} />
        {swaps && (
          <p className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#e8f1ea] px-2.5 py-1 text-xs font-semibold text-[#174d33]" data-testid="card-swaps">
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{swaps}
          </p>
        )}
        {qualifiesFreeDelivery(c) && (
          <p className="mt-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-[#e8c878]/30 px-2.5 py-1 text-xs font-semibold text-[#174d33]" data-testid="free-delivery-tag">
            <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />Free delivery in Nairobi CBD
          </p>
        )}
        {c.price != null && (
          <p className="mt-auto flex items-baseline gap-2 pt-1" data-testid="combo-card-price">
            <span className="font-display text-xl font-bold text-[#9b3a22]">{ksh(c.price)}</span>
            {c.startingNormalTotal != null && c.startingNormalTotal > c.price && (
              <span className="text-sm text-muted-foreground line-through"><span className="sr-only">Normally </span>{ksh(c.startingNormalTotal)}</span>
            )}
            {saving && <span className="text-xs font-semibold text-[#9b3a22]" data-testid="card-saving">{saving}</span>}
          </p>
        )}
        <div className={`${c.price != null ? "mt-3" : "mt-auto"} flex items-center gap-2`}>
        <Link to={`/combos/${c.slug}`} className="inline-flex h-11 min-w-0 flex-1 items-center justify-center rounded-full bg-[#1f6b45] px-5 text-sm font-bold text-white hover:brightness-110" aria-label={`See this combo: ${c.name}`}>
          See this combo
        </Link>
        <a {...aboutAttr({ source: "COMBO", combos: [{ slug: c.slug }] })} href={whatsappAskHref(whatsappNumber, c)} target="_blank" rel="noopener noreferrer" aria-label={`Ask on WhatsApp about ${c.name}`} data-testid="card-whatsapp"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-[#25d366]/60 bg-white px-4 text-sm font-bold text-[#128c7e] hover:bg-[#25d366]/10">
          <MessageCircle className="h-4 w-4" aria-hidden="true" />Ask
        </a>
        </div>
      </div>
    </article>
  );
}
