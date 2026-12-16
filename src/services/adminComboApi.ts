// Staff side of combos. All endpoint paths and field names live here (and in src/lib/combos.ts),
// so a change in the store's API is a change in these two files.
import { forgetComboList } from "@/lib/comboListMemory";
import { adminJson } from "@/services/adminApi";
import type { BannerStyle, ComboPriceResult, ComboSize } from "@/lib/combos";
import type { ComboLook } from "@/lib/comboLook";

export type ComboStatus = "DRAFT" | "ON" | "OFF";
export type PictureStatus = "WAITING" | "APPROVED" | "REJECTED";
/** What a customer gets from the combo right now, worked out by the store. */
export type VisibilityState = "DRAFT" | "OFF" | "SCHEDULED" | "LIVE" | "LIVE_NOT_BUYABLE" | "ENDED";
/** sentence: the store's plain words (Nairobi time). reasons: why it cannot be bought (or seen) while on. */
export interface ComboVisibility { state: VisibilityState; startsAt: string | null; endsAt: string | null; sentence: string; reasons: string[] }
export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "MADE_TO_ORDER";
/** units: in stock now (null = made to order). wholeCombos: null = no limit. label: "In stock", "Low: 2 left", "Out of stock". */
export interface ProductStock {
  productId: string; productName: string; packQuantity: number; stockStatus: StockStatus; units: number | null;
  unitsNeeded: number; wholeCombos: number | null; label: string; enough: boolean;
  /** Staff's choice for this product: keep selling when stock runs out. Missing from an older store. */
  allowOversell?: boolean;
}
/** limitNote: set on the slot that limits the combo when few whole combos are possible. */
export interface SlotStock { itemId: string; position: number | null; primary: ProductStock; unitsNeeded: number; wholeCombos: number | null; limitNote: string | null; replacements: ProductStock[] }
/** leftOut: names of products nothing can fill now (the combo goes without them). beyondStock: products that may be sold beyond stock. Both missing from an older store. */
export interface ComboStockReport {
  slots: SlotStock[]; wholeSetsInStock: number | null; notBuyable: string[]; leftOut?: string[]; beyondStock?: string[];
  /** What the starting products come to (normal prices) and the lowest value, when the combo has one. Missing from an older store. */
  startingValue?: number | null; minValue?: number | null;
}

/** packQuantity 1 = single unit, else the pack size. packSold false = no live pack of that size now; warning says so in words. */
export interface AdminReplacement { id?: string; productId: string; productName?: string; packQuantity: number | null; packName?: string | null; unit?: string | null; position?: number; packSold?: boolean; warning?: string | null; allowOversell?: boolean; source?: "STAFF" | "BRAND" }
export interface AdminItem { id?: string; productId: string; productName?: string; packQuantity: number | null; packName?: string | null; unit?: string | null; quantity: number; position?: number; packSold?: boolean; warning?: string | null; allowOversell?: boolean; replacements: AdminReplacement[] }
export interface AdminCombo {
  id: string; slug: string; name: string; description: string | null;
  businessKindId: string | null; businessKindName: string | null;
  size: ComboSize; mode: string;
  /** The lowest combo value in KES when customers may change it (mode FLEXIBLE). Missing from an older store. */
  minValue?: number | null;
  percentOff: number; startsAt: string | null; endsAt: string | null;
  status: ComboStatus; hidden: boolean; pictureId: string | null; pictureCurrent: boolean;
  version: number; largestPercent: number; createdAt: string; updatedAt: string; items: AdminItem[];
  hasWarnings?: boolean; warnings?: string[];
  /** Banner words (store V87); may be missing from an older store. */
  headline?: string | null; tagline?: string | null; badgeText?: string | null; bannerStyle?: BannerStyle | string | null;
  /** Full banner look (JSON) and button words; missing until the store has them. */
  bannerLook?: ComboLook | string | null; buttonText?: string | null;
  /** The live picture and up to 4 product photos (store). Missing from an older store. */
  pictureUrl?: string | null; imageUrls?: string[] | null;
  /** Missing from an older store. */
  visibility?: ComboVisibility | null; stock?: ComboStockReport | null;
}
export interface ComboSaveItem {
  /** The slot's id from an earlier read: keeps the slot (and the carts that hold it) when saving again. */
  id?: string;
  productId: string; packQuantity: number; packName: string | null; quantity: number;
  /** true = keep selling when this runs out; false (default) = stop at what we have. */
  allowOversell: boolean;
  replacements: Array<{ productId: string; packQuantity: number; packName: string | null; allowOversell: boolean; source?: "STAFF" | "BRAND" }>;
}
export interface ComboSaveBody {
  /** The version this screen loaded; the store refuses the save (409 COMBO_EDITED_ELSEWHERE) when someone else saved since. */
  version?: number;
  name: string; description: string; businessKindId: string | null; size: ComboSize;
  mode: "FIXED" | "FLEXIBLE";
  /** Required (above 0) with FLEXIBLE; null with FIXED. */
  minValue: number | null;
  percentOff: number; startsAt: string | null; endsAt: string | null; hidden: boolean;
  headline: string | null; tagline: string | null; badgeText: string | null; bannerStyle: BannerStyle;
  /** The look as an object (the store keeps it as JSON); bannerStyle stays the nearest old preset. */
  bannerLook: ComboLook; buttonText: string | null;
  items: ComboSaveItem[];
}
export interface TryLineBody { comboItemId?: string | null; productId: string; packQuantity: number; quantity: number }
export interface TryBody {
  rules: { mode: "FIXED"; percentOff: number; keepLevel: null; steps: null; neverDiscountedThis: string[] | null };
  lines: TryLineBody[];
  /** Given: the try works on these contents (unsaved edits). Null: the saved contents. */
  startingLines: TryLineBody[] | null;
}
/** notSellable: one plain reason per product the tried contents cannot be sold with (missing from an older store). */
export interface TryAnswer { result: ComboPriceResult; largestPercent: number; notSellable?: string[] }
export interface ComboChange { id: string; actor: string | null; at: string; what: string; before: unknown; after: unknown }
export interface ComboPicture { id: string; url: string; status: PictureStatus; comboVersion: number; current: boolean; costUsd: number | null; madeBy: string | null; approvedBy: string | null; approvedAt: string | null }
export interface BusinessKind { id: string; name: string; slug: string; industryId: string | null; industryName: string | null; position: number | null; active: boolean; whoFor?: string | null; faqs?: KindFaq[] | null }
export interface KindFaq { question: string; answer: string }
export interface BusinessKindBody { name: string; industryId?: string | null; position?: number | null; active: boolean; whoFor?: string | null; faqs?: KindFaq[] }
export interface ComboLimits { largestPercent: number; updatedBy: string | null; updatedAt: string | null }
export interface NeverDiscounted { id: string; comboId: string | null; productId: string; productName: string; addedBy: string | null; addedAt: string }
export interface ProductTier { id: string; collectionName: string; quantity: number }
/** A combo on the test store, as the live store sees it. liveComboId is set once it has been brought. */
export type FromTestStatus = "READY" | "MISSING" | "ALREADY_MOVED";
export interface FromTestCombo { testId: string; name: string; pictureUrl: string | null; status: FromTestStatus; missing: string[]; liveComboId: string | null }
export interface FromTestResult { testId: string; ok: boolean; liveComboId: string | null; message: string | null }
export interface TestCatalogueRefresh { created: number; updated: number; skipped: number; skippedReasons: string[] }

export type SwapSource = "STAFF" | "BRAND" | "SUGGESTED";
export interface SwapOption {
  replacementId: string | null; productId: string; productName: string; brand: string | null; imageUrl: string | null;
  packQuantity: number; packName: string | null; unit?: string | null; unitPrice: number; quantity: number;
  /** KES; plus means dearer for this product's amount. */
  difference: number; source: SwapSource; available: boolean;
}
export interface SlotSwaps {
  comboItemId: string; productId: string; productName: string; brand: string | null; imageUrl: string | null;
  packQuantity: number; packName: string | null; unit?: string | null; quantity: number; unitPrice: number;
  swaps: SwapOption[]; suggested: SwapOption[]; room: number;
}
export interface ComboSwaps {
  comboId: string; name: string; slug: string; mode: "FIXED" | "FLEXIBLE"; status: ComboStatus; version: number;
  slots: SlotSwaps[]; confirmed: number; suggested: number; brands: string[];
}
export interface SwapPick { productId: string; packQuantity: number }

const j = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const put = (body: unknown): RequestInit => ({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** Sent on window after any combo save on the staff side (the combos test page reloads the customer side). */
export const COMBO_SAVED_EVENT = "moments-admin-combo-saved";

/** A write: on success, tell the page something was saved. */
function saved<T>(p: Promise<T>): Promise<T> {
  return p.then((v) => {
    forgetComboList(); // the shop pages in this tab ask the store again
    if (typeof window !== "undefined") window.dispatchEvent(new Event(COMBO_SAVED_EVENT));
    return v;
  });
}

export const adminComboApi = {
  list: () => adminJson<AdminCombo[]>("/api/v1/admin/combos"),
  get: (id: string) => adminJson<AdminCombo>(`/api/v1/admin/combos/${id}`),
  create: (b: ComboSaveBody) => saved(adminJson<AdminCombo>("/api/v1/admin/combos", j(b))),
  update: (id: string, b: ComboSaveBody) => saved(adminJson<AdminCombo>(`/api/v1/admin/combos/${id}`, put(b))),
  setStatus: (id: string, status: ComboStatus) => saved(adminJson<AdminCombo>(`/api/v1/admin/combos/${id}/status`, j({ status }))),
  /** A new DRAFT named "Copy of ...", no picture, no dates. */
  copyCombo: (id: string) => saved(adminJson<AdminCombo>(`/api/v1/admin/combos/${id}/copy`, { method: "POST" })),
  /** Admin only. 409 COMBO_IS_ON when on, 409 COMBO_HAS_ORDERS when it was ever ordered. */
  deleteCombo: (id: string) => saved(adminJson<void>(`/api/v1/admin/combos/${id}`, { method: "DELETE" })),
  tryIt: (id: string, b: TryBody) => adminJson<TryAnswer>(`/api/v1/admin/combos/${id}/try`, j(b)),
  changes: (id: string) => adminJson<ComboChange[]>(`/api/v1/admin/combos/${id}/changes`),
  pictures: (id: string) => adminJson<ComboPicture[]>(`/api/v1/admin/combos/${id}/pictures`),
  /** Makes one with AI; the prompt (optional) is added to the store's own built prompt. Waits for a staff yes. */
  makePicture: (id: string, prompt?: string) =>
    saved(adminJson<ComboPicture>(`/api/v1/admin/combos/${id}/pictures`, prompt && prompt.trim() ? j({ prompt: prompt.trim() }) : { method: "POST" })),
  /** A picture from elsewhere (png, jpeg, webp, up to 8 MB). Saved approved: the person uploading chose it. */
  uploadPicture: (id: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return saved(adminJson<ComboPicture>(`/api/v1/admin/combos/${id}/pictures/upload`, { method: "POST", body: fd }));
  },
  approvePicture: (id: string, pid: string) => saved(adminJson<ComboPicture>(`/api/v1/admin/combos/${id}/pictures/${pid}/approve`, { method: "POST" })),
  rejectPicture: (id: string, pid: string) => saved(adminJson<ComboPicture>(`/api/v1/admin/combos/${id}/pictures/${pid}/reject`, { method: "POST" })),
  kinds: () => adminJson<BusinessKind[]>("/api/v1/admin/business-kinds"),
  createKind: (b: BusinessKindBody) => saved(adminJson<BusinessKind>("/api/v1/admin/business-kinds", j(b))),
  updateKind: (id: string, b: BusinessKindBody) => saved(adminJson<BusinessKind>(`/api/v1/admin/business-kinds/${id}`, put(b))),
  limits: () => adminJson<ComboLimits>("/api/v1/admin/combo-limits"),
  setLimits: (largestPercent: number) => saved(adminJson<ComboLimits>("/api/v1/admin/combo-limits", put({ largestPercent }))),
  neverList: (comboId?: string) => adminJson<NeverDiscounted[]>(`/api/v1/admin/combo-never-discounted${comboId ? `?comboId=${comboId}` : ""}`),
  neverAdd: (productId: string, comboId?: string | null) => saved(adminJson<NeverDiscounted>("/api/v1/admin/combo-never-discounted", j({ productId, comboId: comboId ?? null }))),
  neverRemove: (id: string) => saved(adminJson<void>(`/api/v1/admin/combo-never-discounted/${id}`, { method: "DELETE" })),
  /** Live store only: combos on the test store and whether each can be brought here. */
  fromTestStatus: () => adminJson<{ available: boolean; message?: string | null }>("/api/v1/admin/combos/from-test/status"),
  fromTestList: () => adminJson<FromTestCombo[]>("/api/v1/admin/combos/from-test"),
  /** Live store only: copies the chosen test combos here; they arrive switched off. */
  fromTestBring: (testIds: string[]) => saved(adminJson<FromTestResult[]>("/api/v1/admin/combos/from-test", j({ testIds }))),
  /** Test store only: copies the live products into the test store again. */
  refreshTestCatalogue: () => adminJson<TestCatalogueRefresh>("/api/v1/admin/test-catalogue/refresh", { method: "POST" }),
  swapsAll: () => adminJson<ComboSwaps[]>("/api/v1/admin/combos/swaps"),
  swaps: (id: string) => adminJson<ComboSwaps>(`/api/v1/admin/combos/${id}/swaps`),
  swapConfirmAll: (id: string) => saved(adminJson<ComboSwaps>(`/api/v1/admin/combos/${id}/swaps/confirm-all`, { method: "POST" })),
  /** A suggested match becomes BRAND, anything else STAFF. */
  swapAdd: (id: string, itemId: string, b: SwapPick) => saved(adminJson<ComboSwaps>(`/api/v1/admin/combos/${id}/swaps/${itemId}`, j(b))),
  swapDismiss: (id: string, itemId: string, b: SwapPick) => saved(adminJson<ComboSwaps>(`/api/v1/admin/combos/${id}/swaps/${itemId}/dismiss`, j(b))),
  swapRemove: (id: string, itemId: string, replacementId: string) => saved(adminJson<ComboSwaps>(`/api/v1/admin/combos/${id}/swaps/${itemId}/${replacementId}`, { method: "DELETE" })),
  /** Pack sizes a product is sold in (for picking a pack). */
  async productTiers(productId: string): Promise<ProductTier[]> {
    const p = await adminJson<{ pricingTiers?: ProductTier[] }>(`/api/v1/admin/products/${productId}`);
    return (p.pricingTiers ?? []).map((t) => ({ id: t.id, collectionName: t.collectionName, quantity: t.quantity }));
  },
};
