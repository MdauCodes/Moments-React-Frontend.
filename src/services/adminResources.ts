import { adminJson, adminFetch, ApiError } from "@/services/adminApi";
import type { AdminIssueItem, AdminResolutionReceipt, ResolveLine } from "@/lib/issueItems";

export type PageResponse<T> = { content?: T[]; totalElements?: number; totalPages?: number; number?: number; size?: number };
export type BackendRole = "ROLE_ADMIN" | "ROLE_STAFF";
export type EnquiryStatus = "NEW" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type BlogStatus = "DRAFT" | "PUBLISHED";

export type ComplaintStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";
export type ComplaintAdminDto = {
  id: string;
  orderReference: string;
  customerName: string;
  customerEmail: string;
  /** Not sent by the store today; shown when present. */
  customerPhone?: string | null;
  contactPhone?: string | null;
  reason: string;
  details: string;
  status: ComplaintStatus;
  staffNote?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  /** New store fields: the items the customer picked, and the receipt once it is resolved by item. */
  items?: AdminIssueItem[];
  resolutionReceipt?: AdminResolutionReceipt | null;
};

export type RefundRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "RESOLVED";
/** CANCEL_ORDER: a customer asking us to cancel an order they have already paid for. */
export type RefundDesiredAction = "REFUND" | "REPLACE" | "STORE_CREDIT" | "CANCEL_ORDER";
export type RefundRequestAdminDto = {
  id: string;
  orderReference: string;
  customerEmail: string;
  customerName: string;
  customerPhone?: string | null;
  reason: string;
  desiredAction: RefundDesiredAction;
  status: RefundRequestStatus;
  adminNote?: string | null;
  /** The order's own state right now — how far it got, whether it is paid, and how much. */
  orderStatus?: string | null;
  paymentStatus?: string | null;
  orderTotal?: number | null;
  createdAt: string;
  updatedAt: string;
  items?: AdminIssueItem[];
  resolutionReceipt?: AdminResolutionReceipt | null;
};

export type ResolveBody = { items: ResolveLine[]; staffNote?: string };

export type IndustryDto = { id: string; name: string; slug?: string; description?: string; iconUrl?: string };
export type BusinessType = "SOLE_PROPRIETOR" | "SME" | "LIMITED_COMPANY" | "PARTNERSHIP" | "OTHER";
export type CreditReadinessDto = {
  score: number; label: "Building" | "Promising" | "Strong";
  orderCountPoints: number; spendPoints: number; accountAgePoints: number; recencyPoints: number;
  orderCountMax: number; spendMax: number; accountAgeMax: number; recencyMax: number;
};
export type BusinessAccountDto = {
  id: string; businessName: string; businessType?: BusinessType | null; kraPin?: string | null;
  location: string; road: string; buildingAddress: string;
  industryId?: string | null; industryName?: string | null; contactPersonName: string; contactPersonRole?: string | null;
  phone: string; status: "ACTIVE" | "SUSPENDED"; welcomeCode?: string | null; createdAt: string;
  orderCount?: number | null; totalSpend?: number | null; creditReadiness?: CreditReadinessDto | null;
  creditApprovalStatus: "PENDING" | "APPROVED" | "REJECTED";
  creditApprovalDecidedAt?: string | null; creditApprovalDecidedBy?: string | null;
};
export type PromoCodeDto = {
  id: string;
  code: string;
  discountType: "PERCENT" | "FIXED_AMOUNT";
  discountValue: number;
  minOrderAmount?: number | null;
  maxUses?: number | null;
  usedCount: number;
  expiresAt?: string | null;
  active: boolean;
  /** Set only on an auto-issued Business Account welcome code — not admin-settable. */
  restrictedToUserId?: string | null;
};
export type RewardsTierConfigDto = {
  id: string;
  tierName: string;
  minLifetimePoints: number;
  discountPercent: number;
  perkDescription?: string | null;
  isActive: boolean;
  sortOrder: number;
};
export type RewardsSummaryDto = {
  totalPointsEarned: number;
  totalPointsRedeemed: number;
  netPointsOutstanding: number;
  kesValueRedeemed: number;
  kesValueOutstanding: number;
  creditsPerKes: number;
};
export type ReferralTierConfigDto = {
  id: string;
  tierName: string;
  minOrderAmount: number;
  maxOrderAmount?: number | null;
  referrerCredits: number;
  refereeCredits: number;
  isActive: boolean;
  sortOrder: number;
};
export type MarginSummaryDto = {
  blendedGrossProfitPercent: number | null;
  productsWithCostData: number;
  totalActiveProducts: number;
  creditsPerKes: number;
  existingTiers: ReferralTierConfigDto[];
};
export type TagDto = { id: string; name: string; slug?: string; description?: string };
export type SegmentDto = { id: string; name: string; slug?: string; description?: string; sortOrder?: number };
export type CategoryDto = { id: string; segmentId: string; segmentName?: string; name: string; slug?: string; description?: string; sortOrder?: number; industryIds?: string[]; industryNames?: string[] };
export type SubcategoryDto = { id: string; categoryId: string; categoryName?: string; segmentId?: string; segmentName?: string; name: string; slug?: string; description?: string; sortOrder?: number; industryIds?: string[]; industryNames?: string[] };
export type ProductDto = {
  id: string; name: string; slug?: string; category?: string; description?: string; moq?: number;
  sizes?: string[]; tags?: string[]; keywords?: string[]; primaryImageUrl?: string; imageUrls?: string[];
  isDiscount?: boolean; discountPercent?: number | null; isNewArrival?: boolean; isFastMoving?: boolean; tooBigForLocker?: boolean;
  material?: string; finish?: string; industryIds?: string[]; industries?: IndustryDto[]; monthlyClicks?: number; monthlyEnquiries?: number;
  sku?: string; basePrice?: number; compareAtPrice?: number; stock?: number; stockCount?: number; lowStockThreshold?: number; trackInventory?: boolean;
  stockStatus?: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "MADE_TO_ORDER";
  vatRate?: number; vatExempt?: boolean;
  subcategoryId?: string | null; subcategoryName?: string | null; categoryName?: string | null; segmentName?: string | null;
  curatedTags?: TagDto[]; curatedTagIds?: string[]; tagIds?: string[];
  variants?: Array<{ id?: string; label: string; sku?: string; price?: number; stock?: number }>;
  updatedAt?: string;
};
export type ProductRequest = Omit<ProductDto, "id" | "slug" | "industries" | "monthlyClicks" | "monthlyEnquiries" | "curatedTags" | "curatedTagIds">;

/** What the last Riseller catalog sync flagged about Riseller's OWN data — a unit missing from
 *  the catalog, a self-contradicting packaging row, a pack with no price… — see the backend's
 *  RisellerUomPlanner. generatedAt is null until the first sync after this feature shipped runs. */
export type RisellerUomWarning = { code: string; severity: "WARN" | "INFO"; productName: string; risellerCode: string; detail: string };
export type RisellerUomWarningsSnapshot = { generatedAt: string | null; warnings: RisellerUomWarning[] };
export type BulkClassifyRequest = { productIds: string[]; subcategoryId?: string; clearSubcategory?: boolean; industryIds?: string[]; tagIds?: string[] };
export type BulkClassifyResponse = { updatedCount: number; productIds: string[] };


export type BlogDto = {
  id: string; title: string; slug?: string; excerpt?: string; template?: string; status?: BlogStatus | string;
  coverImageUrl?: string; coverImageAlt?: string; coverImageCaption?: string; secondaryImageUrl?: string;
  body?: unknown; author?: string; tags?: string[]; publishedAt?: string | null; createdAt?: string; updatedAt?: string;
};
export type BlogRequest = Omit<BlogDto, "id" | "slug" | "status" | "publishedAt" | "createdAt" | "updatedAt">;

export type ChangelogCategory = "FEATURE" | "IMPROVEMENT" | "FIX" | "SECURITY";
export type ChangelogEntryDto = {
  id: string; title: string; summary: string; category: ChangelogCategory; author?: string; createdAt?: string;
};
export type ChangelogEntryRequest = { title: string; summary: string; category: ChangelogCategory; author?: string };

export type ChangeRequestType = "PROFILE_UPDATE" | "BUSINESS_ACCOUNT_UPDATE" | "ACCOUNT_DELETION" | "DATA_EXPORT";
export type ChangeRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN";
export type ChangeRequestDto = {
  id: string;
  type: ChangeRequestType;
  status: ChangeRequestStatus;
  requestedById: string;
  requestedByName: string;
  requestedByEmail: string;
  /** JSON string of the proposed fields (PROFILE_UPDATE / BUSINESS_ACCOUNT_UPDATE). Null for ACCOUNT_DELETION. */
  payload?: string | null;
  createdAt: string;
  reviewedById?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
};

export type EnquiryPipelineStatus = "NEW" | "CONTACTED" | "QUALIFIED" | "PROPOSAL_SENT" | "WON" | "LOST" | "ARCHIVED";

export type EnquiryNote = {
  id?: string;
  authorId?: string;
  authorName?: string;
  message: string;
  createdAt?: string;
};

export type EnquiryDto = {
  id: string; referenceNumber?: string; reference?: string;
  status?: EnquiryStatus | EnquiryPipelineStatus;
  assignedTo?: string;
  assignedToId?: string;
  assignedToName?: string;
  /** Append-only internal notes thread. Backend may return either a string blob (legacy) or an array. */
  internalNotes?: string | EnquiryNote[];
  /** Scheduled follow-up date (ISO). */
  followUpAt?: string | null;
  firstContactedAt?: string | null;
  estimatedValue?: number | null;
  productInterest?: string | null;
  name?: string; email?: string; phone?: string; companyName?: string; message?: string; createdAt?: string;
  contact?: { name?: string; email?: string; phone?: string; company?: string }; products?: Array<Record<string, unknown>>; items?: Array<Record<string, unknown>>;
};

export type EnquiryPipelineSummary = Partial<Record<EnquiryPipelineStatus, number>> & Record<string, number>;

export type AuditLogEntry = {
  id: string;
  actorId?: string;
  actorEmail?: string;
  actorName?: string;
  entityType?: string;
  entityId?: string;
  entityLabel?: string;
  action?: string;
  reason?: string;
  /** JSON string from backend describing field changes. */
  changes?: string;
  ipAddress?: string;
  /** Best-effort "City, Country" resolved from ipAddress. */
  locationLabel?: string;
  /** Which admin page/section the action was performed from (frontend route pathname). */
  sourcePage?: string;
  createdAt?: string;
};

export type AppLogEntry = {
  id: number;
  level: string;
  loggerName?: string;
  threadName?: string;
  message?: string;
  stackTrace?: string;
  task?: string;
  actor?: string;
  responseCode?: string;
  success?: boolean;
  createdAt?: string;
};

export type LogDigestSummary = {
  errorCount: number;
  warnCount: number;
  topErrors: Array<{ message: string; count: number }>;
  topWarnings: Array<{ message: string; count: number }>;
};

export type CheckoutFunnelStep = "OPENED" | "CONTACT_COMPLETED" | "DELIVERY_CONFIRMED" | "ORDER_PLACED";

export type CheckoutFunnelStepSummary = {
  step: CheckoutFunnelStep;
  sessions: number;
  pctOfOpened: number;
  pctOfPrevious: number | null;
};

export type CheckoutFunnelSummary = {
  days: number;
  steps: CheckoutFunnelStepSummary[];
  droppedAfterDeliveryConfirmed: number;
};

export type CheckoutFunnelSession = {
  sessionId: string;
  lastStep: CheckoutFunnelStep;
  lastSeenAt: string;
  email?: string;
  phone?: string;
  fulfillmentType?: string;
};

export type PathCount = { path: string; count: number };

export type PathTransition = { fromPath: string; toPath: string; count: number };

export type PageJourneySummary = {
  days: number;
  totalSessions: number;
  totalPageViews: number;
  topEntryPages: PathCount[];
  topExitPages: PathCount[];
  topPages: PathCount[];
};

export type PageJourneySession = {
  sessionId: string;
  path: string[];
  firstSeenAt: string;
  lastSeenAt: string;
  pageViews: number;
};

export type MockModeState = { enabled: boolean; message?: string };

export type UserDto = {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  enabled?: boolean;
  roles?: BackendRole[];
  staffRole?: string;
  staffRoleId?: string;
  staffRoleName?: string;
  staffRoleDisplay?: string;
  permissions?: string[];
  isStaff?: boolean;
  mustChangePassword?: boolean;
  roleId?: string;
  createdAt?: string;
  updatedAt?: string;
};
export type SettingDto = { id?: string; key: string; value: string; description?: string };
export type AdminNotificationDto = {
  id: string;
  type: string;
  title: string;
  message: string;
  orderId?: string | null;
  orderReference?: string | null;
  read: boolean;
  createdAt: string;
};
export type UploadResponse = { url: string; publicId: string };

export type RoleDto = {
  id: string;
  name?: string;
  displayName: string;
  description?: string;
  permissions: string[];
  isDefault?: boolean;
  isSystem?: boolean;
};
export type RoleRequest = { name: string; displayName: string; description?: string; permissions: string[] };

export type CheckoutDryRunItem = { productId: string; productName: string; quantity: number; unitPrice: number; lineTotal: number; found: boolean };
export type CheckoutDryRunRequest = {
  county?: string;
  promoCode?: string;
  redeemPoints?: number;
  items: { productId: string; quantity: number; unitPrice?: number }[];
};
export type CheckoutDryRunResult = {
  items: CheckoutDryRunItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  taxableAmount: number;
  vatAmount: number;
  totalAmount: number;
  appliedPromo?: string | null;
  warnings: string[];
};

export type BirthdayJobMatchResult = {
  userId: string | null;
  email: string | null;
  fullName: string | null;
  isBusinessAnniversary: boolean;
  rewarded: boolean;
  rewardSummary: string | null;
  skippedReason: string | null;
};
export type BirthdayJobRunResult = {
  date: string;
  dryRun: boolean;
  totalMatches: number;
  rewardedCount: number;
  matches: BirthdayJobMatchResult[];
};
export type ProductImageGenerationTriggerType = "SCHEDULED" | "MANUAL";
export type ProductImageGenerationStatus =
  | "IN_PROGRESS" | "COMPLETED" | "COMPLETED_WITH_ERRORS" | "STOPPED_BUDGET_LIMIT" | "STOPPED_GEMINI_QUOTA" | "DELETED" | "INTERRUPTED";
export type ImageGenerationMode = "GENERATE" | "CLEANUP";
export type ProductImageGenerationBatchDto = {
  id: string;
  triggerType: ProductImageGenerationTriggerType;
  mode: ImageGenerationMode;
  status: ProductImageGenerationStatus;
  requestedCount: number;
  succeededCount: number;
  failedCount: number;
  createdAt: string;
  deletedAt: string | null;
};
export type ProductImageGenerationBudgetDto = {
  spentUsd: number;
  ceilingUsd: number;
  remainingUsd: number;
  costPerImageUsd: number;
  candidateCount: number;
};
export type GeneratedProductImageDto = {
  id: string;
  productId: string;
  productName: string;
  imageUrl: string;
  isPrimary: boolean;
  createdAt: string;
};

export type LeadPreviewDto = {
  id: string;
  email: string;
  persona?: string | null;
  source?: string | null;
  trigger?: string | null;
  contacted: boolean;
  createdAt: string;
};

export type TumaBodaWebhookRegistrationResult = {
  webhookId: string | null;
  secret: string | null;
};
export type TumaBodaWebhookStatusDto = {
  configured: boolean;
  webhookId: string | null;
  callbackUrl: string | null;
  sandbox: boolean;
  secret: string | null;
  registeredAt: string | null;
};
export type TumaBodaWebhookListEntry = {
  id: string;
  url: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TaxDocumentStatus = "PENDING" | "GENERATING" | "SENT" | "FAILED" | "EXPIRED";
export type TaxDocumentAdminDto = {
  id: string;
  orderReference: string;
  customerName: string;
  customerPhone: string;
  recipientEmail: string;
  status: TaxDocumentStatus;
  failureReason?: string | null;
  cloudinaryUrl?: string | null;
  sentAt?: string | null;
  createdAt: string;
};


export type DocumentBundleStatus = "PENDING" | "SENT" | "FAILED" | "EXPIRED";
export type DocumentBundleAdminDto = {
  id: string;
  orderReference: string;
  orderStatus: string;
  customerName: string;
  customerPhone: string;
  recipientEmail: string;
  status: DocumentBundleStatus;
  failureReason?: string | null;
  etrCloudinaryUrl?: string | null;
  etrUploadedAt?: string | null;
  sentAt?: string | null;
  createdAt: string;
  receiptUrl?: string | null;
  taxInvoiceUrl?: string | null;
};

function unwrap<T>(data: PageResponse<T> | T[]): { rows: T[]; total: number; totalPages: number } {
  if (Array.isArray(data)) return { rows: data, total: data.length, totalPages: 1 };
  const rows = data.content ?? [];
  return { rows, total: data.totalElements ?? rows.length, totalPages: data.totalPages ?? 1 };
}

function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  });
  const query = search.toString();
  return query ? `?${query}` : "";
}

export const adminResources = {
  uploadImage: (file: File, entity: "products" | "blogs" | "general") => {
    const form = new FormData();
    form.append("file", file);
    form.append("entity", entity);
    return adminJson<UploadResponse>("/api/v1/admin/uploads/image", { method: "POST", body: form });
  },
  industries: {
    list: () => adminJson<IndustryDto[]>("/api/v1/admin/industries"),
    create: (body: Partial<IndustryDto>) => adminJson<IndustryDto>("/api/v1/admin/industries", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<IndustryDto>) => adminJson<IndustryDto>(`/api/v1/admin/industries/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string, opts?: { reassignTo?: string }) =>
      adminJson<void>(`/api/v1/admin/industries/${encodeURIComponent(id)}${qs({ reassignTo: opts?.reassignTo })}`, { method: "DELETE" }),
  },
  businessAccounts: {
    list: (params: { q?: string; page?: number; size?: number }) =>
      adminJson<PageResponse<BusinessAccountDto>>(`/api/v1/admin/business-accounts${qs(params)}`),
    get: (id: string) => adminJson<BusinessAccountDto>(`/api/v1/admin/business-accounts/${encodeURIComponent(id)}`),
    /** null for an Individual Shopper (backend returns 204, no BusinessAccount exists). */
    getByUserId: async (userId: string) => {
      const res = await adminFetch(`/api/v1/admin/business-accounts/by-user/${encodeURIComponent(userId)}`);
      if (res.status === 204) return null;
      if (!res.ok) throw new Error(`Failed to load business account (${res.status})`);
      return (await res.json()) as BusinessAccountDto;
    },
    update: (id: string, body: Partial<BusinessAccountDto> & { industryId?: string | null }) =>
      adminJson<BusinessAccountDto>(`/api/v1/admin/business-accounts/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    setStatus: (id: string, status: "ACTIVE" | "SUSPENDED") =>
      adminJson<BusinessAccountDto>(`/api/v1/admin/business-accounts/${encodeURIComponent(id)}/status${qs({ status })}`, { method: "PATCH" }),
    /** Records admin's trade-profile decision — no functional effect yet, see the backend's own
     *  CreditApprovalStatus doc comment. Basis for the call: lifetime value + creditReadiness. */
    setCreditApproval: (id: string, status: "PENDING" | "APPROVED" | "REJECTED") =>
      adminJson<BusinessAccountDto>(`/api/v1/admin/business-accounts/${encodeURIComponent(id)}/credit-approval${qs({ status })}`, { method: "PATCH" }),
  },
  taxDocuments: {
    list: (params: { status?: TaxDocumentStatus; page?: number; size?: number }) =>
      adminJson<PageResponse<TaxDocumentAdminDto>>(`/api/v1/admin/tax-documents${qs(params)}`),
    retry: (id: string) => adminJson<TaxDocumentAdminDto>(`/api/v1/admin/tax-documents/${encodeURIComponent(id)}/retry`, { method: "POST" }),
    async preview(id: string): Promise<Blob> {
      const res = await adminFetch(`/api/v1/admin/tax-documents/${encodeURIComponent(id)}/preview`);
      if (!res.ok) throw new Error(`Failed to render preview (${res.status})`);
      return res.blob();
    },
  },
  documentBundles: {
    list: (params: { status?: DocumentBundleStatus; page?: number; size?: number }) =>
      adminJson<PageResponse<DocumentBundleAdminDto>>(`/api/v1/admin/document-bundles${qs(params)}`),
    byOrder: (orderReference: string) =>
      adminJson<DocumentBundleAdminDto>(`/api/v1/admin/document-bundles/by-order/${encodeURIComponent(orderReference)}`),
    uploadEtr: (id: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      return adminJson<DocumentBundleAdminDto>(`/api/v1/admin/document-bundles/${encodeURIComponent(id)}/upload-etr`, { method: "POST", body: form });
    },
    retry: (id: string) =>
      adminJson<DocumentBundleAdminDto>(`/api/v1/admin/document-bundles/${encodeURIComponent(id)}/retry`, { method: "POST" }),
  },
  devTools: {
    checkoutDryRun: (body: CheckoutDryRunRequest) =>
      adminJson<CheckoutDryRunResult>("/api/v1/admin/dev-tools/checkout-dry-run", { method: "POST", body: JSON.stringify(body) }),
    stkPushTest: (body: { phone: string; amount: number }) =>
      adminJson<{ checkoutRequestId: string; status: string }>("/api/v1/admin/dev-tools/stk-push-test", { method: "POST", body: JSON.stringify(body) }),
    simulateCallback: (body: { checkoutRequestId: string; success: boolean }) =>
      adminJson<{ message: string }>("/api/v1/admin/dev-tools/stk-push-test/simulate-callback", { method: "POST", body: JSON.stringify(body) }),
    async previewTaxInvoice(orderReference: string): Promise<Blob> {
      const res = await adminFetch(`/api/v1/admin/dev-tools/tax-invoice-preview/${encodeURIComponent(orderReference)}`);
      if (!res.ok) throw new Error(`Failed to render preview (${res.status})`);
      return res.blob();
    },
    sendTestTaxInvoiceEmail: (body: { orderReference: string; email: string }) =>
      adminJson<{ message: string }>("/api/v1/admin/dev-tools/test-tax-invoice-email", { method: "POST", body: JSON.stringify(body) }),
    previewBirthdayJob: (date: string) =>
      adminJson<BirthdayJobRunResult>(`/api/v1/admin/dev-tools/birthday-job/preview${qs({ date })}`),
    runBirthdayJob: (date: string) =>
      adminJson<BirthdayJobRunResult>(`/api/v1/admin/dev-tools/birthday-job/run${qs({ date })}`, { method: "POST" }),
    previewLeadDigest: () =>
      adminJson<LeadPreviewDto[]>("/api/v1/admin/dev-tools/lead-digest/preview"),
    sendLeadDigestNow: () =>
      adminJson<LeadPreviewDto[]>("/api/v1/admin/dev-tools/lead-digest/run", { method: "POST" }),
    runRisellerSyncNow: () =>
      adminJson<{ message: string }>("/api/v1/admin/dev-tools/riseller-sync/run", { method: "POST" }),
    previewMadeToOrderReplacement: () =>
      adminJson<{ message: string }>("/api/v1/admin/dev-tools/riseller-mto-replacement/preview", { method: "POST" }),
    runMadeToOrderReplacementNow: () =>
      adminJson<{ message: string }>("/api/v1/admin/dev-tools/riseller-mto-replacement/run", { method: "POST" }),
    previewLogDigest: () =>
      adminJson<LogDigestSummary>("/api/v1/admin/dev-tools/log-digest/preview"),
    sendLogDigestNow: () =>
      adminJson<LogDigestSummary>("/api/v1/admin/dev-tools/log-digest/run", { method: "POST" }),
    tumaBodaWebhookStatus: () =>
      adminJson<TumaBodaWebhookStatusDto>("/api/v1/admin/dev-tools/tumaboda-webhook/status"),
    tumaBodaWebhookRegister: (body: { callbackUrl: string; sandbox: boolean }) =>
      adminJson<TumaBodaWebhookRegistrationResult>("/api/v1/admin/dev-tools/tumaboda-webhook/register", { method: "POST", body: JSON.stringify(body) }),
    tumaBodaWebhookList: (sandbox: boolean) =>
      adminJson<{ webhooks: TumaBodaWebhookListEntry[] }>(`/api/v1/admin/dev-tools/tumaboda-webhook/list${qs({ sandbox })}`),
    tumaBodaWebhookDelete: (webhookId: string, sandbox: boolean) =>
      adminJson<{ message: string }>(`/api/v1/admin/dev-tools/tumaboda-webhook/${encodeURIComponent(webhookId)}${qs({ sandbox })}`, { method: "DELETE" }),
  },
  productImageGeneration: {
    getCandidateCount: () =>
      adminJson<number>("/api/v1/admin/products/image-generation/candidates"),
    getBudget: () =>
      adminJson<ProductImageGenerationBudgetDto>("/api/v1/admin/products/image-generation/budget"),
    runBatch: (limit: number) =>
      adminJson<ProductImageGenerationBatchDto>("/api/v1/admin/products/image-generation/run", {
        method: "POST",
        body: JSON.stringify({ limit }),
      }),
    listBatches: () =>
      adminJson<ProductImageGenerationBatchDto[]>("/api/v1/admin/products/image-generation/batches"),
    getBatch: (id: string) =>
      adminJson<ProductImageGenerationBatchDto>(`/api/v1/admin/products/image-generation/batches/${encodeURIComponent(id)}`),
    getBatchImages: (id: string) =>
      adminJson<GeneratedProductImageDto[]>(`/api/v1/admin/products/image-generation/batches/${encodeURIComponent(id)}/images`),
    deleteBatch: (id: string) =>
      adminJson<void>(`/api/v1/admin/products/image-generation/batches/${encodeURIComponent(id)}`, { method: "DELETE" }),
    getCleanupCandidateCount: () =>
      adminJson<number>("/api/v1/admin/products/image-generation/cleanup/candidates"),
    getCleanupBudget: () =>
      adminJson<ProductImageGenerationBudgetDto>("/api/v1/admin/products/image-generation/cleanup/budget"),
    runCleanupBatch: (limit: number) =>
      adminJson<ProductImageGenerationBatchDto>("/api/v1/admin/products/image-generation/cleanup/run", {
        method: "POST",
        body: JSON.stringify({ limit }),
      }),
    runCleanupForProduct: (productId: string) =>
      adminJson<ProductImageGenerationBatchDto>(`/api/v1/admin/products/image-generation/cleanup/run/${encodeURIComponent(productId)}`, {
        method: "POST",
      }),
    resetAllCleanups: () =>
      adminJson<number>("/api/v1/admin/products/image-generation/cleanup/reset-all", { method: "POST" }),
  },
  devLogs: {
    list: async (params: Record<string, string | number | boolean | undefined> = {}) =>
      unwrap(await adminJson<PageResponse<AppLogEntry> | AppLogEntry[]>(`/api/v1/admin/logs${qs(params)}`)),
  },
  checkoutFunnel: {
    summary: (days: number) =>
      adminJson<CheckoutFunnelSummary>(`/api/v1/admin/checkout-funnel/summary?days=${days}`),
    droppedSessions: (days: number, limit = 200) =>
      adminJson<CheckoutFunnelSession[]>(`/api/v1/admin/checkout-funnel/dropped-sessions?days=${days}&limit=${limit}`),
  },
  pageJourney: {
    summary: (days: number) =>
      adminJson<PageJourneySummary>(`/api/v1/admin/page-journey/summary?days=${days}`),
    transitions: (days: number, limit = 20) =>
      adminJson<PathTransition[]>(`/api/v1/admin/page-journey/transitions?days=${days}&limit=${limit}`),
    sessions: (days: number, limit = 200) =>
      adminJson<PageJourneySession[]>(`/api/v1/admin/page-journey/sessions?days=${days}&limit=${limit}`),
  },
  promoCodes: {
    list: () => adminJson<PromoCodeDto[]>("/api/v1/admin/promo-codes"),
    create: (body: Partial<PromoCodeDto>) => adminJson<PromoCodeDto>("/api/v1/admin/promo-codes", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<PromoCodeDto>) => adminJson<PromoCodeDto>(`/api/v1/admin/promo-codes/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/promo-codes/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },
  rewardsTiers: {
    list: () => adminJson<RewardsTierConfigDto[]>("/api/v1/admin/referral/rewards-tiers"),
    create: (body: Partial<RewardsTierConfigDto>) => adminJson<RewardsTierConfigDto>("/api/v1/admin/referral/rewards-tiers", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<RewardsTierConfigDto>) => adminJson<RewardsTierConfigDto>(`/api/v1/admin/referral/rewards-tiers/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/referral/rewards-tiers/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },
  rewardsSummary: {
    get: () => adminJson<RewardsSummaryDto>("/api/v1/admin/referral/summary"),
  },
  referralTiers: {
    list: () => adminJson<ReferralTierConfigDto[]>("/api/v1/admin/referral/tiers"),
    create: (body: Partial<ReferralTierConfigDto>) => adminJson<ReferralTierConfigDto>("/api/v1/admin/referral/tiers", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<ReferralTierConfigDto>) => adminJson<ReferralTierConfigDto>(`/api/v1/admin/referral/tiers/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/referral/tiers/${encodeURIComponent(id)}`, { method: "DELETE" }),
    seed: (tiers: Partial<ReferralTierConfigDto>[]) => adminJson<ReferralTierConfigDto[]>("/api/v1/admin/referral/tiers/seed", { method: "POST", body: JSON.stringify(tiers) }),
  },
  marginSummary: {
    get: () => adminJson<MarginSummaryDto>("/api/v1/admin/referral/margin-summary"),
  },
  tags: {
    list: () => adminJson<TagDto[]>("/api/v1/admin/tags"),
    create: (body: Partial<TagDto>) => adminJson<TagDto>("/api/v1/admin/tags", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<TagDto>) => adminJson<TagDto>(`/api/v1/admin/tags/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/tags/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },
  segments: {
    list: () => adminJson<SegmentDto[]>("/api/v1/admin/segments"),
    create: (body: Partial<SegmentDto>) => adminJson<SegmentDto>("/api/v1/admin/segments", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<SegmentDto>) => adminJson<SegmentDto>(`/api/v1/admin/segments/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string, opts?: { reassignTo?: string; cascade?: boolean }) =>
      adminJson<void>(`/api/v1/admin/segments/${encodeURIComponent(id)}${qs({ reassignTo: opts?.reassignTo, cascade: opts?.cascade })}`, { method: "DELETE" }),
  },
  categories: {
    list: (segmentId?: string) => adminJson<CategoryDto[]>(`/api/v1/admin/categories${qs({ segmentId })}`),
    create: (body: { segmentId: string; name: string; description?: string; sortOrder?: number; industryIds?: string[] }) =>
      adminJson<CategoryDto>("/api/v1/admin/categories", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<{ segmentId: string; name: string; description?: string; sortOrder?: number; industryIds?: string[] }>) =>
      adminJson<CategoryDto>(`/api/v1/admin/categories/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string, opts?: { reassignTo?: string; cascade?: boolean }) =>
      adminJson<void>(`/api/v1/admin/categories/${encodeURIComponent(id)}${qs({ reassignTo: opts?.reassignTo, cascade: opts?.cascade })}`, { method: "DELETE" }),
  },
  subcategories: {
    list: (categoryId?: string) => adminJson<SubcategoryDto[]>(`/api/v1/admin/subcategories${qs({ categoryId })}`),
    create: (body: { categoryId: string; name: string; description?: string; sortOrder?: number; industryIds?: string[] }) =>
      adminJson<SubcategoryDto>("/api/v1/admin/subcategories", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<{ categoryId: string; name: string; description?: string; sortOrder?: number; industryIds?: string[] }>) =>
      adminJson<SubcategoryDto>(`/api/v1/admin/subcategories/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string, opts?: { reassignTo?: string; cascade?: boolean }) =>
      adminJson<void>(`/api/v1/admin/subcategories/${encodeURIComponent(id)}${qs({ reassignTo: opts?.reassignTo, cascade: opts?.cascade })}`, { method: "DELETE" }),
  },
  products: {
    list: async (params: Record<string, string | number | boolean | undefined>) => unwrap(await adminJson<PageResponse<ProductDto> | ProductDto[]>(`/api/v1/admin/products${qs(params)}`)),
    get: (id: string) => adminJson<ProductDto>(`/api/v1/admin/products/${encodeURIComponent(id)}`),
    create: (body: ProductRequest) => adminJson<ProductDto>("/api/v1/admin/products", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<ProductRequest>) => adminJson<ProductDto>(`/api/v1/admin/products/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/products/${encodeURIComponent(id)}`, { method: "DELETE" }),
    bulkClassify: (body: BulkClassifyRequest) =>
      adminJson<BulkClassifyResponse>("/api/v1/admin/products/bulk-classify", { method: "PATCH", body: JSON.stringify(body) }),
    listDeleted: async (params: Record<string, string | number | boolean | undefined>) =>
      unwrap(await adminJson<PageResponse<ProductDto> | ProductDto[]>(`/api/v1/admin/products/deleted${qs(params)}`)),
    restore: (id: string) =>
      adminJson<ProductDto>(`/api/v1/admin/products/${encodeURIComponent(id)}/restore`, { method: "POST" }),
  },
  inventory: {
    getLowStock: () => adminJson<ProductDto[]>("/api/v1/admin/products/inventory/low-stock"),
    getOutOfStock: () => adminJson<ProductDto[]>("/api/v1/admin/products/inventory/out-of-stock"),
    getRisellerWarnings: () =>
      adminJson<RisellerUomWarningsSnapshot>("/api/v1/admin/products/inventory/riseller-warnings"),
    adjustStock: (id: string, body: { type: string; delta: number; reason?: string }) =>
      adminJson<ProductDto>(`/api/v1/admin/products/${encodeURIComponent(id)}/stock/adjust`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    setStock: (id: string, count: number, reason?: string) =>
      adminJson<ProductDto>(
        `/api/v1/admin/products/${encodeURIComponent(id)}/stock/set?count=${count}${reason ? `&reason=${encodeURIComponent(reason)}` : ""}`,
        { method: "PUT" },
      ),
  },

  blogs: {
    list: (params: Record<string, string | number | undefined> = {}) => adminJson<BlogDto[]>(`/api/v1/admin/blogs${qs(params)}`),
    create: (body: BlogRequest) => adminJson<BlogDto>("/api/v1/admin/blogs", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<BlogRequest>) => adminJson<BlogDto>(`/api/v1/admin/blogs/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    publish: (id: string) => adminJson<BlogDto>(`/api/v1/admin/blogs/${encodeURIComponent(id)}/publish`, { method: "POST" }),
    unpublish: (id: string) => adminJson<BlogDto>(`/api/v1/admin/blogs/${encodeURIComponent(id)}/unpublish`, { method: "POST" }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/blogs/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },
  changelog: {
    list: () => adminJson<ChangelogEntryDto[]>("/api/v1/admin/changelog"),
    create: (body: ChangelogEntryRequest) => adminJson<ChangelogEntryDto>("/api/v1/admin/changelog", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<ChangelogEntryRequest>) => adminJson<ChangelogEntryDto>(`/api/v1/admin/changelog/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/changelog/${encodeURIComponent(id)}`, { method: "DELETE" }),
  },
  changeRequests: {
    list: async (params: Record<string, string | number | undefined>) =>
      unwrap(await adminJson<PageResponse<ChangeRequestDto> | ChangeRequestDto[]>(`/api/v1/admin/change-requests${qs(params)}`)),
    approve: (id: string, reason?: string) =>
      adminJson<ChangeRequestDto>(`/api/v1/admin/change-requests/${encodeURIComponent(id)}/approve`, {
        method: "POST",
        body: JSON.stringify({ reason: reason || undefined }),
      }),
    reject: (id: string, reason: string) =>
      adminJson<ChangeRequestDto>(`/api/v1/admin/change-requests/${encodeURIComponent(id)}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
  },
  enquiries: {
    list: async (params: Record<string, string | number | undefined>) => unwrap(await adminJson<PageResponse<EnquiryDto> | EnquiryDto[]>(`/api/v1/admin/enquiries${qs(params)}`)),
    update: (id: string, body: Partial<EnquiryDto> & { note?: string; addNote?: string }) =>
      adminJson<EnquiryDto>(`/api/v1/admin/enquiries/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
    pipelineSummary: () => adminJson<EnquiryPipelineSummary>("/api/v1/admin/enquiries/pipeline/summary"),
    followUpsDue: () => adminJson<EnquiryDto[]>("/api/v1/admin/enquiries/follow-ups/due"),
  },
  auditLogs: {
    list: async (params: Record<string, string | number | undefined> = {}) =>
      unwrap(await adminJson<PageResponse<AuditLogEntry> | AuditLogEntry[]>(`/api/v1/admin/audit-logs${qs(params)}`)),
  },
  mockMode: {
    get: () => adminJson<MockModeState>("/api/v1/admin/mock-mode"),
    set: (enabled: boolean) =>
      adminJson<MockModeState>(`/api/v1/admin/mock-mode?enabled=${enabled ? "true" : "false"}`, { method: "PUT" }),
  },
  /** SUPER_ADMIN-only gate on manually marking a stuck TumaBoda payment as paid — see
   *  TumaBodaStuckPaymentOverrideService's Javadoc on the backend for why this is separate from
   *  the equivalent override on Manual Delivery/Pickup orders. */
  tumaBodaPaymentOverride: {
    get: () => adminJson<MockModeState>("/api/v1/admin/tumaboda-payment-override"),
    set: (enabled: boolean) =>
      adminJson<MockModeState>(`/api/v1/admin/tumaboda-payment-override?enabled=${enabled ? "true" : "false"}`, { method: "PUT" }),
  },
  users: {
    list: async (params: Record<string, string | number | boolean | undefined> = {}) => {
      const data = await adminJson<PageResponse<UserDto> | UserDto[]>(`/api/v1/admin/users${qs(params)}`);
      return unwrap(data).rows;
    },
    create: (body: Partial<UserDto> & { password?: string; roleId?: string; staffRoleId?: string }) => adminJson<UserDto>("/api/v1/admin/users", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: Partial<UserDto> & { password?: string; resetPassword?: boolean; roleId?: string; staffRoleId?: string }) => adminJson<UserDto>(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" }),
    resetPassword: (id: string) => adminJson<void>(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ resetPassword: true }) }),
    listAssignable: () => adminJson<UserDto[]>("/api/v1/admin/users/assignable"),
  },
  roles: {
    list: () => adminJson<RoleDto[]>("/api/v1/admin/roles"),
    create: (body: RoleRequest) => adminJson<RoleDto>("/api/v1/admin/roles", { method: "POST", body: JSON.stringify(body) }),
    update: (id: string, body: RoleRequest) => adminJson<RoleDto>(`/api/v1/admin/roles/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) }),
    remove: (id: string) => adminJson<void>(`/api/v1/admin/roles/${encodeURIComponent(id)}`, { method: "DELETE" }),
    listPermissions: () => adminJson<string[]>("/api/v1/admin/permissions"),
  },
  settings: {
    list: () => adminJson<SettingDto[]>("/api/v1/admin/settings"),
    upsert: (body: SettingDto) => adminJson<SettingDto>("/api/v1/admin/settings", { method: "PUT", body: JSON.stringify(body) }),
  },
  notifications: {
    list: () => adminJson<{ content: AdminNotificationDto[] }>("/api/v1/admin/notifications?size=20"),
    unreadCount: () => adminJson<{ count: number }>("/api/v1/admin/notifications/unread-count"),
    unreadCountByTab: () => adminJson<Record<string, number>>("/api/v1/admin/notifications/unread-count-by-tab"),
    markRead: (id: string) => adminJson<void>(`/api/v1/admin/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" }),
    markAllRead: () => adminJson<void>("/api/v1/admin/notifications/read-all", { method: "PATCH" }),
    /** Clears one sidebar tab's badge — call the instant an admin actually navigates to that
     *  fulfillment-mode board (see board.$mode.tsx). */
    markReadByFulfillmentType: (type: string) =>
      adminJson<void>(`/api/v1/admin/notifications/read-by-fulfillment-type/${encodeURIComponent(type)}`, { method: "PATCH" }),
  },
  push: {
    vapidPublicKey: () => adminJson<{ publicKey: string }>("/api/v1/admin/push/vapid-public-key"),
    subscribe: (body: { endpoint: string; p256dh: string; auth: string }) =>
      adminJson<void>("/api/v1/admin/push/subscribe", { method: "POST", body: JSON.stringify(body) }),
  },
  complaints: {
    list: (status?: ComplaintStatus) =>
      adminJson<ComplaintAdminDto[]>(`/api/v1/admin/complaints${status ? `?status=${status}` : ""}`),
    update: (id: string, body: { status: ComplaintStatus; staffNote?: string }) =>
      adminJson<ComplaintAdminDto>(`/api/v1/admin/complaints/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    resolve: (id: string, body: ResolveBody) =>
      adminJson<ComplaintAdminDto>(`/api/v1/admin/complaints/${encodeURIComponent(id)}/resolve`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
  },
  resolutionReceipts: {
    /** The receipt PDF as a file, for opening or saving. */
    pdf: async (id: string): Promise<Blob> => {
      const res = await adminFetch(`/api/v1/admin/resolution-receipts/${encodeURIComponent(id)}/pdf`);
      if (!res.ok) throw new ApiError({ status: res.status, message: "The receipt isn't available right now." });
      return res.blob();
    },
  },
  refundRequests: {
    list: () => adminJson<RefundRequestAdminDto[]>("/api/v1/admin/refund-requests"),
    resolve: (id: string, body: ResolveBody) =>
      adminJson<RefundRequestAdminDto>(`/api/v1/admin/refund-requests/${encodeURIComponent(id)}/resolve`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    updateStatus: (id: string, body: { status: RefundRequestStatus; adminNote?: string }) =>
      adminJson<RefundRequestAdminDto>(`/api/v1/admin/refund-requests/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  },
};
