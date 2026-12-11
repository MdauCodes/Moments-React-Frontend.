import { adminJson } from "@/services/adminApi";
import type { Light } from "@/lib/comboProfit";

const BASE = "/api/v1/admin/combo-profit";
const MARKUP = "/api/v1/admin/online-markup";

export interface ProfitSettings {
  floorPercent: number | null;
  cbdDeliveryCost: number;
  paymentFeePercent: number;
  freeDeliveryFrom: number;
  largestPercent: number;
}

export interface ProfitLine {
  productId: string;
  productName: string;
  packQuantity: number;
  packName: string | null;
  quantity: number;
  unitPrice: number;
  sellingTotal: number;
  discount: number;
  pricePaid: number;
  cost: number | null;
  marginKsh: number | null;
  marginPercent: number | null;
  light: Light;
  costMissing: boolean;
  noDiscountReason: string | null;
}

export interface HiddenFigures {
  deliveryCost: number;
  paymentFee: number;
  coupons: number;
  marginKsh: number | null;
  marginPercent: number | null;
  light: Light;
}

export interface ProfitCombo {
  comboId: string;
  name: string;
  slug: string;
  status: "DRAFT" | "ON" | "OFF";
  mode: "FIXED" | "FLEXIBLE" | "OPEN";
  familyName: string | null;
  version: number;
  percentOff: number;
  worstPercent: number;
  discountEditable: boolean;
  januaryCouponsValue: number | null;
  cost: number | null;
  sellingTotal: number;
  discountableTotal: number;
  discount: number;
  pricePaid: number;
  marginKsh: number | null;
  marginPercent: number | null;
  light: Light;
  costMissing: boolean;
  missingCostProducts: string[];
  maxPercentForFloor: number | null;
  hidden: HiddenFigures;
  lines: ProfitLine[];
}

export interface ProfitOverview {
  settings: ProfitSettings;
  openAlerts: number;
  combos: ProfitCombo[];
}

export interface Figures {
  percentOff: number;
  discount: number;
  pricePaid: number;
  marginKsh: number | null;
  marginPercent: number | null;
}

export interface DiscountPreview {
  before: Figures;
  after: Figures;
  floorPercent: number | null;
  allowed: boolean;
  reason: string | null;
  maxPercentForFloor: number | null;
}

export interface ProfitChange {
  id: string;
  comboId: string | null;
  comboName: string | null;
  at: string;
  actorName: string | null;
  what: "DISCOUNT" | "FLOOR" | "COSTS" | "MARKUP" | "FLOOR_CUT" | "RULES" | string;
  before: unknown;
  after: unknown;
}

export interface ProfitAlert {
  id: string;
  comboId: string;
  comboName: string;
  raisedAt: string;
  floorPercent: number | null;
  marginBeforePercent: number | null;
  marginAfterPercent: number | null;
  percentBefore: number | null;
  percentAfter: number | null;
  stillUnder: boolean;
}

export interface FloorResult extends ProfitSettings {
  combosUnder?: string[];
}

export interface MarkupState {
  markupPercent: number;
  markupOn: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface MarkupPreview {
  productsChecked: number;
  productsChanging: number;
  adminPricedSkipped: number;
  examples: { productId: string; name: string; risellerPrice: number; priceNow: number; priceAfter: number }[];
}

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const adminProfitApi = {
  overview: () => adminJson<ProfitOverview>(`${BASE}/combos`),
  previewDiscount: (id: string, percentOff: number) =>
    adminJson<DiscountPreview>(`${BASE}/combos/${encodeURIComponent(id)}/discount/preview`, { method: "POST", ...json({ percentOff }) }),
  saveDiscount: (id: string, percentOff: number, expectedVersion: number) =>
    adminJson<ProfitCombo>(`${BASE}/combos/${encodeURIComponent(id)}/discount`, { method: "PUT", ...json({ percentOff, expectedVersion }) }),
  changes: (comboId?: string) =>
    adminJson<ProfitChange[]>(`${BASE}/changes${comboId ? `?comboId=${encodeURIComponent(comboId)}` : ""}`),
  setFloor: (floorPercent: number | null) => adminJson<FloorResult>(`${BASE}/settings/floor`, { method: "PUT", ...json({ floorPercent }) }),
  setCosts: (cbdDeliveryCost: number, paymentFeePercent: number) =>
    adminJson<ProfitSettings>(`${BASE}/settings/costs`, { method: "PUT", ...json({ cbdDeliveryCost, paymentFeePercent }) }),
  alerts: () => adminJson<ProfitAlert[]>(`${BASE}/alerts`),
  seen: (id: string) => adminJson<void>(`${BASE}/alerts/${encodeURIComponent(id)}/seen`, { method: "POST" }),
  markup: () => adminJson<MarkupState>(MARKUP),
  previewMarkup: (markupPercent: number, markupOn: boolean) =>
    adminJson<MarkupPreview>(`${MARKUP}/preview`, { method: "POST", ...json({ markupPercent, markupOn }) }),
  saveMarkup: (markupPercent: number, markupOn: boolean) =>
    adminJson<MarkupState>(MARKUP, { method: "PUT", ...json({ markupPercent, markupOn }) }),
};
