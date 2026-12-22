// The ways one product can be bought, for the staff order window. Same rule as the shop and the store
// (CartService.validateTierSelection): every switched-on pack, plus the single unit where it is sold alone.
import { individualUnitLabel, isBulkContainerUomName } from "@/lib/uomLabel";

export interface StaffBuyOption {
  id: string;
  label: string;
  price: number;
  /** Undefined for the single unit. */
  tierId?: string;
}

interface Buyable {
  basePrice?: number | null;
  individualSalesEnabled?: boolean | null;
  risellerUomName?: string | null;
  pricingTiers?: unknown;
}

interface Tier {
  id?: string;
  collectionName?: string;
  collectionPrice?: number;
  enabled?: boolean | null;
}

const SINGLE = "single";

export function staffBuyOptions(p: Buyable): StaffBuyOption[] {
  const tiers = (Array.isArray(p.pricingTiers) ? (p.pricingTiers as Tier[]) : [])
    .filter((t) => t.id && t.enabled !== false && Number(t.collectionPrice) > 0)
    .map((t) => ({
      id: t.id!,
      label: t.collectionName || "Pack",
      price: Number(t.collectionPrice),
      tierId: t.id,
    }));
  const single =
    p.individualSalesEnabled === true &&
    Number(p.basePrice) > 0 &&
    !isBulkContainerUomName(p.risellerUomName);
  return single
    ? [
        {
          id: SINGLE,
          label: `Single ${individualUnitLabel(p.risellerUomName)}`,
          price: Number(p.basePrice),
        },
        ...tiers,
      ]
    : tiers;
}
