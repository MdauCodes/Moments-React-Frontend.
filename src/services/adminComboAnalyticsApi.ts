import { adminJson } from "@/services/adminApi";

export interface ComboStats {
  timesBought: number;
  combosSold: number;
  sales: number;
  customerSaved: number;
  momentsGot: number | null;
  momentsGotPercent: number | null;
  costMissingLines: number;
  views: number;
  addedToCart: number;
  checkoutRate: number | null;
  averageOrder: number | null;
}

export interface TopSwap {
  productName: string;
  times: number;
}

export interface ComboSalesRow extends ComboStats {
  comboId: string | null;
  name: string;
  slug: string | null;
  kind: string | null;
  status: "ON" | "OFF" | "DRAFT" | null;
  swapsUsed: number;
  topSwaps: TopSwap[];
}

export interface ComboDay {
  date: string;
  sales: number;
  orders: number;
}

export interface TopComboDays {
  comboId: string | null;
  name: string;
  points: { date: string; sales: number }[];
}

export interface ComboAnalytics {
  from: string;
  to: string;
  costNote: string | null;
  viewsNote: string | null;
  totals: ComboStats;
  combos: ComboSalesRow[];
  days: ComboDay[];
  topComboDays: TopComboDays[];
}

export const adminComboAnalyticsApi = {
  get: (from: string, to: string) =>
    adminJson<ComboAnalytics>(
      `/api/v1/admin/combo-analytics?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    ),
};
