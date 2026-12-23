import {
  UtensilsCrossed,
  Croissant,
  Sprout,
  Shirt,
  ShoppingCart,
  Gift,
  Sparkles,
  Pill,
  Stamp,
  Zap,
  Wrench,
  PencilLine,
  HardHat,
  Truck,
  SprayCan,
  Building2,
  type LucideIcon,
} from "lucide-react";
import { industries } from "@/data/products";
import { apiUrl, apiFetch, getSessionId } from "@/config/api";
import type { Product, Industry } from "@/data/products";
import type { Blog, BlogBody, BlogStatus, BlogTemplate } from "@/data/blogs";
import { seedBlogs } from "@/data/blogs";
import { MOCK_PRODUCTS } from "@/data/mockProducts";

type PageResponse<T> = { content: T[] };
export type Segment = { id: string; name: string; slug?: string; description?: string; sortOrder?: number };
export type Category = { id: string; segmentId: string; segmentName?: string; name: string; slug?: string; description?: string; sortOrder?: number; industryIds?: string[]; industryNames?: string[] };
export type Subcategory = { id: string; categoryId: string; categoryName?: string; segmentId?: string; segmentName?: string; name: string; slug?: string; description?: string; sortOrder?: number; industryIds?: string[]; industryNames?: string[] };
export type Tag = { id: string; name: string; slug?: string; description?: string };
type ProductApiDto = Partial<Product> & {
  id: string;
  slug: string;
  name: string;
  primaryImageUrl?: string;
  imageUrls?: string[];
  stockStatus?: string;
  stockCount?: number;
  industries?: Array<{ id?: string | number; displayId?: string | number; slug?: string }>;
};

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(apiUrl(path));
  if (!res.ok) throw new Error(`API request failed: ${res.status}`);
  return res.json() as Promise<T>;
}

// Backend blog DTO (com...blog.dto.BlogDto): flat cover fields are already nested as
// coverImage:{url,alt,caption} server-side; secondaryImage is a bare URL string or null;
// body is the raw stored jsonb (the structured {template,data} shape BlogBodyRenderer expects).
type BackendBlogDto = {
  id: string;
  slug: string;
  title: string;
  excerpt?: string | null;
  template?: string | null;
  status?: string | null;
  coverImage?: { url?: string | null; alt?: string | null; caption?: string | null } | null;
  secondaryImage?: string | null;
  body?: unknown;
  author?: string | null;
  tags?: string[] | null;
  readingTimeMin?: number | null;
  publishedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

// Backend posts + the four original in-repo posts not already present by slug, newest first.
function mergeStaticBlogs(backend: Blog[]): Blog[] {
  const seen = new Set(backend.map((b) => b.slug));
  const statics = seedBlogs.filter((b) => b.status === "published" && !seen.has(b.slug));
  return [...backend, ...statics].sort((a, b) => {
    const ad = a.publishedAt ?? a.createdAt ?? "";
    const bd = b.publishedAt ?? b.createdAt ?? "";
    return bd.localeCompare(ad);
  });
}

function adaptBlog(dto: BackendBlogDto): Blog {
  const hasStructuredBody =
    !!dto.body && typeof dto.body === "object" && "template" in (dto.body as Record<string, unknown>);
  // Legacy rows (or a post saved with the old TipTap editor) have no {template,data} body —
  // fall back to a minimal renderable body rather than crashing BlogBodyRenderer's switch.
  const body: BlogBody = hasStructuredBody
    ? (dto.body as BlogBody)
    : ({ template: "explanatory", data: { problem: "", mechanism: "", takeaway: dto.excerpt ?? "" } } as BlogBody);

  return {
    id: dto.id,
    slug: dto.slug,
    title: dto.title,
    excerpt: dto.excerpt ?? "",
    template: (dto.template || body.template || "educative") as BlogTemplate,
    status: dto.status === "PUBLISHED" ? "published" : "draft",
    coverImage: {
      url: dto.coverImage?.url ?? "",
      alt: dto.coverImage?.alt ?? dto.title,
      caption: dto.coverImage?.caption ?? undefined,
    },
    secondaryImage: dto.secondaryImage ? { url: dto.secondaryImage, alt: "" } : undefined,
    body,
    author: dto.author ?? "Moments Packaging Kenya",
    tags: dto.tags ?? [],
    readingTimeMin: dto.readingTimeMin ?? 3,
    publishedAt: dto.publishedAt ?? null,
    createdAt: dto.createdAt ?? dto.publishedAt ?? new Date().toISOString(),
    updatedAt: dto.updatedAt ?? dto.createdAt ?? new Date().toISOString(),
  };
}

function normalizeIndustryIds(p: ProductApiDto): string[] {
  if (p.industryIds?.length) return p.industryIds.map(String);
  return (p.industries ?? [])
    .map((industry) => industry.id ?? industry.displayId ?? industries.find((i) => i.slug === industry.slug)?.id)
    .filter((id): id is string | number => id !== undefined && id !== null)
    .map(String);
}

function normalizePricingTiers(raw: any): Array<any> {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t) => t && (t.collectionName || t.quantity != null))
    .map((t, i) => {
      const quantity = Number(t.quantity ?? 0) || 0;
      const pricePerUnit = Number(t.pricePerUnit ?? 0) || 0;
      const collectionPrice = Number(t.collectionPrice ?? quantity * pricePerUnit) || 0;
      const originalPricePerUnit = t.originalPricePerUnit != null ? Number(t.originalPricePerUnit) : undefined;
      const originalCollectionPrice = t.originalCollectionPrice != null ? Number(t.originalCollectionPrice) : undefined;
      return {
        id: String(t.id ?? `tier-${i}`),
        collectionName: String(t.collectionName ?? `Tier ${i + 1}`),
        quantity,
        pricePerUnit,
        collectionPrice,
        sortOrder: t.sortOrder != null ? Number(t.sortOrder) : i,
        originalPricePerUnit:
          originalPricePerUnit && originalPricePerUnit > pricePerUnit ? originalPricePerUnit : undefined,
        originalCollectionPrice:
          originalCollectionPrice && originalCollectionPrice > collectionPrice ? originalCollectionPrice : undefined,
        uomName: t.uomName,
        uomDescription: t.uomDescription,
        enabled: t.enabled !== false,
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeProduct(p: ProductApiDto): Product {
  const originalBasePrice = (p as any).originalBasePrice != null ? Number((p as any).originalBasePrice) : undefined;
  return {
    ...p,
    category: p.category ?? "bags",
    description: p.description ?? "",
    moq: p.moq ?? 1,
    primaryImageUrl: p.primaryImageUrl ?? p.imageUrls?.[0],
    imageUrls: p.imageUrls ?? [],
    isDiscount: p.isDiscount ?? false,
    isNewArrival: p.isNewArrival ?? false,
    isFastMoving: p.isFastMoving ?? false,
    tags: p.tags ?? [],
    sizes: p.sizes ?? [],
    industryIds: normalizeIndustryIds(p),
    totalClicks: p.totalClicks ?? 0,
    monthlyClicks: p.monthlyClicks ?? 0,
    totalEnquiries: p.totalEnquiries ?? 0,
    monthlyEnquiries: p.monthlyEnquiries ?? 0,
    individualSalesEnabled: (p as any).individualSalesEnabled ?? true,
    risellerUomName: (p as any).risellerUomName ?? undefined,
    productCode: (p as any).productCode ?? undefined,
    pricingTiers: normalizePricingTiers((p as any).pricingTiers),
    stock: (p as any).stockCount ?? (p as any).stock ?? 0,
    lowStockThreshold: (p as any).lowStockThreshold ?? 50,
    trackInventory: (p as any).stockStatus !== "MADE_TO_ORDER",
    stockStatus: (p as any).stockStatus ?? "MADE_TO_ORDER",
    originalBasePrice:
      originalBasePrice && p.basePrice && originalBasePrice > p.basePrice ? originalBasePrice : undefined,
  } as Product;
}

const iconBySlug = new Map(industries.map((industry) => [industry.slug, industry.icon]));

// Keyword → icon fallback for any backend-created industry that isn't one of the original 8
// hardcoded ones in ALL_INDUSTRIES — without this, every such industry collapsed to the same
// icon (industries[0].icon, always the Food & Beverage fork), which read as a UI bug since
// distinct industries all looked identical. Matched against name + slug + description, first
// keyword group that hits wins; genuinely unmatched industries fall back to a neutral building
// icon rather than silently reusing an unrelated one.
// Ordered most-specific-first — Array.find stops at the first hit, so a narrower
// group (e.g. bakeries) must be listed before a broader one that would otherwise
// steal the match (e.g. general food & beverage). Keyword lists are also kept
// mutually exclusive on ambiguous terms like "wellness" so two different real
// industries (e.g. Beauty vs. Pharmaceutical) don't collapse onto the same icon.
const ICON_KEYWORDS: Array<{ icon: LucideIcon; words: string[] }> = [
  { icon: Croissant, words: ["bak", "pastry", "confection", "patisserie"] },
  { icon: UtensilsCrossed, words: ["food", "beverage", "restaurant", "cafe", "coffee", "kitchen"] },
  { icon: Sprout, words: ["agri", "farm", "produce", "horticulture", "dairy"] },
  { icon: Sparkles, words: ["beauty", "cosmetic", "skincare", "haircare", "spa", "wellness", "personal care"] },
  { icon: Pill, words: ["health", "medical", "pharma", "clinic", "prescription", "hospital"] },
  { icon: Shirt, words: ["fashion", "apparel", "clothing", "textile", "garment", "boutique"] },
  { icon: ShoppingCart, words: ["retail", "ecommerce", "e-commerce", "wholesale", "shop", "store"] },
  { icon: Stamp, words: ["brand", "branding", "custom", "private label"] },
  { icon: Gift, words: ["hospitality", "hotel", "event", "catering", "wedding", "gifting"] },
  { icon: Zap, words: ["electronic", "gadget", "tech", "device"] },
  { icon: Wrench, words: ["manufactur", "industrial", "hardware", "tools", "spares", "factory"] },
  { icon: HardHat, words: ["construction", "building material", "cement"] },
  { icon: Truck, words: ["logistics", "transport", "courier", "delivery"] },
  { icon: SprayCan, words: ["clean", "hygiene", "sanit", "detergent"] },
  { icon: PencilLine, words: ["stationery", "office", "school", "education", "supplies"] },
];

function iconByKeyword(industry: Partial<Industry>): LucideIcon | undefined {
  const haystack = `${industry.name ?? ""} ${industry.slug ?? ""} ${industry.description ?? ""}`.toLowerCase();
  return ICON_KEYWORDS.find((group) => group.words.some((w) => haystack.includes(w)))?.icon;
}

function normalizeIndustry(industry: Partial<Industry> & { displayId?: number }): Industry {
  const fallback = industries.find((i) => i.slug === industry.slug || i.id === industry.id);
  return {
    id: industry.id ?? fallback?.id ?? String(industry.displayId ?? ""),
    name: industry.name ?? fallback?.name ?? "Industry",
    slug: industry.slug ?? fallback?.slug ?? "industry",
    icon: fallback?.icon ?? iconBySlug.get(industry.slug ?? "") ?? iconByKeyword(industry) ?? Building2,
    description: industry.description ?? fallback?.description ?? "",
    tagline: industry.tagline ?? fallback?.tagline,
    keywords: industry.keywords ?? fallback?.keywords ?? [],
  };
}

/** In-flight/result cache for getSegments — see its comment below. Module-scoped, so it lives
 *  for the page load and resets on a real reload. */
let segmentsRequest: Promise<Segment[]> | null = null;

export const api = {
  getConfig: async () => ({
    blogsEnabled: true,
    emailCaptureEnabled: true,
  }),

  // Blog — real backend (/api/v1/public/blogs, PUBLISHED only) merged with the four original
  // in-repo posts that predate the CMS and aren't in the DB. adaptBlog() maps the backend DTO
  // and tolerates a null cover image (uploaded from admin later). Backend wins on slug collision.
  getBlogs: async (params?: { status?: BlogStatus; template?: BlogTemplate; limit?: number }): Promise<Blog[]> => {
    let backend: Blog[] = [];
    try {
      const dtos = await getJson<BackendBlogDto[]>(
        `/api/v1/public/blogs${qs({ template: params?.template })}`,
      );
      backend = dtos.map(adaptBlog);
    } catch {
      // A blog API hiccup must never blank out or hang the /blog page — fall back to statics only.
    }
    let all = mergeStaticBlogs(backend);
    if (params?.template) all = all.filter((b) => b.template === params.template);
    if (params?.limit) all = all.slice(0, params.limit);
    return all;
  },

  getBlogBySlug: async (slug: string): Promise<Blog | null> => {
    try {
      return adaptBlog(await getJson<BackendBlogDto>(`/api/v1/public/blogs/${encodeURIComponent(slug)}`));
    } catch {
      return seedBlogs.find((b) => b.slug === slug && b.status === "published") ?? null;
    }
  },

  getLatestBlogs: async (limit = 3): Promise<Blog[]> => {
    let backend: Blog[] = [];
    try {
      const dtos = await getJson<BackendBlogDto[]>(`/api/v1/public/blogs/latest?limit=${Math.max(limit, 10)}`);
      backend = dtos.map(adaptBlog);
    } catch {
      /* fall back to statics only */
    }
    return mergeStaticBlogs(backend).slice(0, limit);
  },

  getRelatedBlogs: async (excludeSlug: string, limit = 2): Promise<Blog[]> => {
    let backend: Blog[] = [];
    try {
      const dtos = await getJson<BackendBlogDto[]>(
        `/api/v1/public/blogs/${encodeURIComponent(excludeSlug)}/related`,
      );
      backend = dtos.map(adaptBlog);
    } catch {
      /* fall back to statics only */
    }
    // Backend's own related picks first, then top up from statics if short of `limit`.
    const staticExtra = seedBlogs.filter(
      (b) => b.status === "published" && b.slug !== excludeSlug && !backend.some((x) => x.slug === b.slug),
    );
    return [...backend, ...staticExtra].filter((b) => b.slug !== excludeSlug).slice(0, limit);
  },

  getProducts: async (params?: {
    industryId?: string;
    industryIds?: string[];
    isDiscount?: boolean;
    isNewArrival?: boolean;
    isFastMoving?: boolean;
    category?: string;
    /** Repeated query params — the backend combines several with OR (union of matching
     *  products), for picking multiple subcategories/categories within an industry. */
    subcategoryId?: string[];
    categoryId?: string[];
    tagId?: string;
    page?: number;
    size?: number;
    sort?: string;
  }) => {
    const flat: Record<string, string | number | boolean | undefined> = {
      industryId: params?.industryId,
      isDiscount: params?.isDiscount,
      isNewArrival: params?.isNewArrival,
      isFastMoving: params?.isFastMoving,
      category: params?.category,
      tagId: params?.tagId,
      page: params?.page ?? 0,
      size: params?.size ?? 20,
      sort: params?.sort ?? "createdAt,desc",
    };
    const search = new URLSearchParams();
    Object.entries(flat).forEach(([k, v]) => {
      if (v !== undefined && v !== "") search.set(k, String(v));
    });
    if (params?.industryIds?.length) {
      params.industryIds.forEach((id) => search.append("industryId", id));
    }
    if (params?.subcategoryId?.length) {
      params.subcategoryId.forEach((id) => search.append("subcategoryId", id));
    }
    if (params?.categoryId?.length) {
      params.categoryId.forEach((id) => search.append("categoryId", id));
    }
    const data = await getJson<PageResponse<Product> | Product[]>(`/api/v1/public/products?${search.toString()}`);
    return (Array.isArray(data) ? data : data.content).map(normalizeProduct);
  },

  getDiversifiedProducts: async (params?: { page?: number; size?: number }) => {
    const page = params?.page ?? 0;
    const size = params?.size ?? 20;
    const data = await getJson<PageResponse<Product> | Product[]>(
      `/api/v1/public/products/diversified?page=${page}&size=${size}`,
    );
    return (Array.isArray(data) ? data : data.content).map(normalizeProduct);
  },

  searchProducts: async (q: string, limit?: number) => {
    if (!q || q.trim().length < 2) return [];
    const data = await getJson<Product[] | PageResponse<Product>>(
      `/api/v1/public/products/search${qs({ q: q.trim(), limit })}`,
    );
    const list = Array.isArray(data) ? data : (data?.content ?? []);
    return list.map(normalizeProduct).filter((p) => !!p.slug);
  },

  getRecommended: async () => {
    const data = await getJson<Product[]>("/api/v1/public/products/recommended");
    return data.map(normalizeProduct);
  },

  // Signed-in customer's own "recommended for you" products (reorder-due + global reorder
  // popularity). Auth required, mirrors getRecommendedSubcategories below.
  getRecommendedProductsPersonalized: async (): Promise<Product[]> => {
    const res = await apiFetch("/api/v1/customer/orders/recommended-products", { auth: true });
    if (!res.ok) throw new Error(`API request failed: ${res.status}`);
    const data = (await res.json()) as ProductApiDto[];
    return data.map(normalizeProduct);
  },

  // Deals tab: genuine discounts (Product.isDiscount, real price cut) mixed with cosmetic
  // slow-mover badges (dealType COSMETIC — no real price change; cosmeticDiscountPercent is
  // display guidance only, see DealItemDto on the backend). Returns Product objects with the
  // COSMETIC ones display-augmented (a synthetic originalBasePrice/isDiscount/discountPercent
  // computed here, purely for ProductCard to render a struck-through "was" price) — the real
  // basePrice a customer actually pays is never touched.
  getDeals: async (): Promise<Product[]> => {
    const data = await getJson<Array<{ product: ProductApiDto; dealType: "GENUINE" | "COSMETIC"; cosmeticDiscountPercent?: number }>>(
      "/api/v1/public/deals",
    );
    return data.map((entry) => {
      const product = normalizeProduct(entry.product);
      if (entry.dealType !== "COSMETIC" || !entry.cosmeticDiscountPercent) return product;
      const percent = entry.cosmeticDiscountPercent;
      const multiplier = 1 + percent / 100;
      // Most of the catalogue is tier/collection-priced, not basePrice-direct — ProductCard reads
      // originalCollectionPrice per tier for that path (originalBasePrice only ever renders for
      // individually-sold, non-tiered items), so both need the same synthetic "was" markup or the
      // -X% badge shows with no struck-through price behind it for most products.
      const pricingTiers = (product.pricingTiers ?? []).map((t: any) =>
        t.collectionPrice
          ? { ...t, originalCollectionPrice: Math.round(t.collectionPrice * multiplier) }
          : t,
      );
      return {
        ...product,
        isDiscount: true,
        discountPercent: percent,
        originalBasePrice: product.basePrice ? Math.round(product.basePrice * multiplier) : product.originalBasePrice,
        pricingTiers,
      };
    });
  },

  getIndustries: async () => {
    const data = await getJson<Array<Partial<Industry> & { displayId?: number }>>("/api/v1/public/industries");
    return data.map(normalizeIndustry);
  },

  // Fetched once on the registration wizard's final step, same pattern as getIndustries — not
  // re-queried per keystroke. "Other" free text is resolved server-side at submission.
  getPurchasePurposes: async () => getJson<Array<{ id: string; label: string }>>("/api/v1/public/purchase-purposes"),

  // Deduped per page load. Segments are a small, slow-moving taxonomy that three independent
  // components on the homepage alone now ask for (the Shop mega-menu in the nav, the hero's
  // category chips, the "Shop by category" grid), plus the products page — previously that was
  // three or four identical requests racing each other on the critical path. A failure is not
  // cached, so a component that retries later still gets a real attempt.
  getSegments: async () => {
    if (!segmentsRequest) {
      segmentsRequest = getJson<Segment[]>("/api/v1/public/segments").catch((err) => {
        segmentsRequest = null;
        throw err;
      });
    }
    return segmentsRequest;
  },

  getCategories: async (params?: { segmentId?: string; industryId?: string }) =>
    getJson<Category[]>(`/api/v1/public/categories${qs({ segmentId: params?.segmentId, industryId: params?.industryId })}`),

  getSubcategories: async (params?: { categoryId?: string; industryId?: string }) =>
    getJson<Subcategory[]>(`/api/v1/public/subcategories${qs({ categoryId: params?.categoryId, industryId: params?.industryId })}`),

  // "Popular subcategories" — anonymous-visitor suggestion, ranked by aggregate product clicks.
  getPopularSubcategories: async (params?: { industryId?: string; limit?: number }) =>
    getJson<Subcategory[]>(`/api/v1/public/subcategories/popular${qs({ industryId: params?.industryId, limit: params?.limit })}`),

  // "Recommended for you" — signed-in customer's own past-purchase-based suggestion. Auth
  // required, so this goes through apiFetch (auth: true) rather than the plain getJson used by
  // every other call in this file.
  getRecommendedSubcategories: async (limit?: number): Promise<Subcategory[]> => {
    const res = await apiFetch(`/api/v1/customer/orders/recommended-subcategories${qs({ limit })}`, { auth: true });
    if (!res.ok) throw new Error(`API request failed: ${res.status}`);
    return res.json() as Promise<Subcategory[]>;
  },

  getTags: async () => getJson<Tag[]>("/api/v1/public/tags"),

  getProductBySlug: async (slug: string): Promise<Product | null> => {
    try {
      const data = await getJson<Product>(`/api/v1/public/products/${encodeURIComponent(slug)}`);
      return normalizeProduct(data);
    } catch {
      return MOCK_PRODUCTS.find((p) => p.slug === slug) ?? null;
    }
  },

  submitEnquiry: async (payload: unknown) => {
    const res = await fetch(apiUrl("/api/v1/public/enquiries"), {
      method: "POST",
      // The session id lets the enquiry be tied to how the visitor found us.
      headers: { "Content-Type": "application/json", "X-Session-Id": getSessionId() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      // The status rides along on the error so the form can tell a rate limit (wait and retry)
      // apart from a rejected field (fix something) apart from a real outage (try WhatsApp) —
      // all three used to surface as the same "something went wrong".
      const err = new Error(`Enquiry failed: ${res.status}`) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }
    return res.json() as Promise<{ id: string; reference?: string; success?: boolean }>;
  },

  submitLead: async (email: string, persona: string) => {
    const res = await fetch(apiUrl("/api/v1/public/leads"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, persona }),
    });
    if (!res.ok) throw new Error(`Lead capture failed: ${res.status}`);
    return { success: true };
  },

  trackClick: async (productId: string) => {
    try {
      await fetch(apiUrl(`/api/v1/public/products/${encodeURIComponent(productId)}/click`), {
        method: "POST",
      });
    } catch {
      /* ignore tracking errors */
    }
  },
};
