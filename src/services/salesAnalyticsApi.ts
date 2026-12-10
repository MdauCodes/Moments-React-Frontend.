// Changes (add, edit, remove) skip the switched off mapping: a 403 there means no permission, not Coming soon.
// Client for the Sales and revenue API (contract: ANALYTICS-CONTRACT.md). Money is a JSON number in KES.
import { adminJson, ApiError } from "@/services/adminApi";
import type {
  Bucket, MissingCostProduct, RevenueMonth, StockItem, TrendPoint,
} from "@/lib/salesAnalytics";

const BASE = "/api/v1/admin/analytics/sales";

export interface SalesStatus { enabled: boolean; canView: boolean; canSeeRevenue: boolean; canManageCosts: boolean }
export interface SalesTotals { value: number; orders: number; valuePerOrder: number | null }
export interface SalesTrend {
  by: Bucket; from: string; to: string;
  points: TrendPoint[];
  total: SalesTotals;
  previous: SalesTotals & { from: string; to: string };
}
export interface SalesProductRow { kind: "PRODUCT" | "COMBO"; id: string | null; name: string; units: number; orders: number; value: number }
export interface SalesStock { inStock: number; low: number; out: number; items: StockItem[] }
export interface SalesDelivery {
  modes: { mode: string; orders: number; value: number; sharePercent: number }[];
  months: { month: string; counts: Record<string, number> }[];
}
export interface SalesRevenue {
  months: (RevenueMonth & { costsByCategory?: { categoryId: string; name: string; amount: number }[] })[];
  total: { revenue: number; costOfGoods: number; costs: number; left: number };
}
export interface SalesCost {
  id: string; month: string; categoryId: string; categoryName: string; amount: number; note: string | null;
  createdBy?: string; createdAt?: string; updatedBy?: string | null; updatedAt?: string | null;
}
export interface CostCategory { id: string; name: string; sortOrder: number; active: boolean }
export interface CostBody { month: string; categoryId: string; amount: number; note: string }
export type { MissingCostProduct };

/** The page is switched off for this person. The store answers 403 with code SWITCHED_OFF; the shared fetch
 *  helper reports every 403 the same way, so any 403 after /status said yes is treated as "switched off". */
export class SalesSwitchedOffError extends Error {
  constructor() { super("The Sales and revenue page is switched off"); this.name = "SalesSwitchedOffError"; }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await adminJson<T>(`${BASE}${path}`, init);
  } catch (err) {
    if (err instanceof ApiError && (err.code === "SWITCHED_OFF" || err.status === 403)) throw new SalesSwitchedOffError();
    throw err;
  }
}

const q = (o: Record<string, string | number>) => "?" + new URLSearchParams(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]))).toString();

export const salesApi = {
  status: () => adminJson<SalesStatus>(`${BASE}/status`),
  trend: (from: string, to: string, by: Bucket) => call<SalesTrend>(`/trend${q({ from, to, by })}`),
  products: (from: string, to: string, by: "value" | "units", limit = 20) => call<{ items: SalesProductRow[] }>(`/products${q({ from, to, by, limit })}`),
  stock: () => call<SalesStock>("/stock"),
  delivery: (from: string, to: string) => call<SalesDelivery>(`/delivery${q({ from, to })}`),
  revenue: (from: string, to: string) => call<SalesRevenue>(`/revenue${q({ from, to })}`),
  costs: (month: string) => call<SalesCost[]>(`/costs${q({ month })}`),
  addCost: (b: CostBody) => adminJson<SalesCost>(`${BASE}/costs`, { method: "POST", body: JSON.stringify(b) }),
  updateCost: (id: string, b: CostBody) => adminJson<SalesCost>(`${BASE}/costs/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(b) }),
  removeCost: (id: string) => adminJson<void>(`${BASE}/costs/${encodeURIComponent(id)}`, { method: "DELETE" }),
  categories: () => call<CostCategory[]>("/cost-categories"),
  addCategory: (name: string) => adminJson<CostCategory>(`${BASE}/cost-categories`, { method: "POST", body: JSON.stringify({ name }) }),
};
