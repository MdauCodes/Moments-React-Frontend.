import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Truck } from "lucide-react";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { ComboShareButton } from "@/components/combos/ComboShare";
import { ComboWhatsAppButton, FREE_DELIVERY_FROM, FreeDeliveryNote, freeDeliveryApplies } from "@/components/combos/ComboExtras";
import { ComboPageInside, type InsideRow } from "@/components/combos/ComboPageInside";
import { ComboPageSizes } from "@/components/combos/ComboPageSizes";
import { ComboPageBar, ComboPageButton, type ComboPageAction } from "@/components/combos/ComboPageBar";
import { endsText, fmtPercent, type ComboCard, type ComboItemPreview } from "@/lib/combos";
import { ksh } from "@/lib/comboSaving";

/** What the customer pays now. null: no money can be shown (it could not be worked out). */
export interface ComboPagePrice {
  total: number;
  /** The normal price, when there is a saving to show against it. */
  old: number | null;
  percent: number | null;
  saving: number | null;
}

function Delivery({ total }: { total: number }) {
  if (freeDeliveryApplies(total)) return <FreeDeliveryNote price={total} />;
  return (
    <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-forest" data-testid="delivery-gap">
      <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />Add {ksh(Math.ceil(FREE_DELIVERY_FROM - total))} more for free CBD delivery
    </p>
  );
}

interface Props {
  card: ComboCard;
  description: string | null;
  items: ReadonlyArray<Pick<ComboItemPreview, "name" | "imageUrl">>;
  price: ComboPagePrice | null;
  /** False hides the delivery line (the combo is under its lowest value). */
  showDelivery?: boolean;
  /** Messages under the price: why it cannot be added, Try again. */
  status?: ReactNode;
  action: ComboPageAction;
  inside: InsideRow[];
  leftOut: string | null;
  needs: boolean;
  /** The editing controls, drawn only while open. */
  controls: ReactNode;
  rules?: string[];
  testId?: string;
}

/** The combo page's top part. Phones read it top to bottom; computers get the picture and list on the left and the
 *  price card, staying in view, on the right. */
export function ComboPageLayout({ card, description, items, price, showDelivery = true, status, action, inside, leftOut, needs, controls, rules = [], testId }: Props) {
  const saving = price?.saving ?? 0;
  const ends = endsText(card.endsAt);
  return (
    <section className="mx-auto max-w-6xl px-5 pb-10 pt-4 lg:px-8" data-testid={testId}>
      <Link to="/combos" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-accent-ink hover:underline">All combos</Link>
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-5 lg:grid-rows-[auto_1fr]">
        <div className="relative min-w-0 lg:col-span-3 lg:col-start-1 lg:row-start-1">
          <div className="aspect-[3/2] w-full overflow-hidden rounded-2xl bg-secondary" data-testid="combo-picture">
            <ComboPicture card={card} items={items} sizes="(min-width: 1024px) 660px, 100vw" />
          </div>
          {saving > 0 && <span className="absolute left-3 top-3 rounded-full bg-[#9b3a22] px-3 py-1.5 text-xs font-bold text-white" data-testid="save-badge">Save {ksh(saving)}</span>}
          <div className="absolute right-3 top-3 [&>button]:min-h-[44px]"><ComboShareButton card={card} items={items} /></div>
        </div>

        <div className="min-w-0 lg:col-span-2 lg:col-start-4 lg:row-span-2 lg:row-start-1">
          <div className="lg:sticky lg:top-24 lg:rounded-2xl lg:border lg:border-forest/20 lg:bg-card lg:p-5" data-testid="price-card" aria-live="polite">
            <h1 className="break-words font-display text-2xl font-semibold">{card.name}</h1>
            {description && <p className="mt-1 break-words text-sm text-muted-foreground">{description}</p>}
            {price && (
              <>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1" data-testid="combo-price">
                  <span className="text-3xl font-bold tabular-nums" data-testid="price-now">{ksh(price.total)}</span>
                  {price.old != null && price.old > price.total && <s className="text-sm text-muted-foreground" data-testid="price-old">{ksh(price.old)}</s>}
                  {price.percent != null && price.percent > 0 && <span className="text-sm font-bold text-[#9b3a22]" data-testid="price-off">{fmtPercent(price.percent)} off</span>}
                </p>
                {showDelivery && <Delivery total={price.total} />}
              </>
            )}
            {ends && <p className="mt-2 text-sm font-semibold text-[#9b3a22]" data-testid="offer-ends">{ends}</p>}
            {status}
            <ComboPageButton action={action} price={price?.total ?? null} testId="add-to-cart" viewTestId="view-cart" className="mt-4 hidden lg:flex" />
          </div>
        </div>

        <div className="min-w-0 lg:col-span-3 lg:col-start-1 lg:row-start-2">
          <ComboPageInside rows={inside} leftOut={leftOut} needs={needs}>{controls}</ComboPageInside>
          <ComboWhatsAppButton name={card.name} slug={card.slug} />
          <ComboPageSizes slug={card.slug} />
          {rules.length > 0 && (
            <ul className="mt-5 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
              {rules.map((r) => <li key={r}>{r}</li>)}
            </ul>
          )}
        </div>
      </div>
      <ComboPageBar>
        <ComboPageButton action={action} price={price?.total ?? null} testId="add-to-cart-bar" viewTestId="bar-view-cart" className="flex" />
      </ComboPageBar>
    </section>
  );
}
