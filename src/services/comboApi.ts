import { apiFetch } from "@/config/api";
import {
  parseComboPriceConflict,
  type ComboCard,
  type ComboDetail,
  type ComboPriceResponse,
  type ComboSize,
  type ComboSwap,
  type LineInput,
} from "@/lib/combos";

const SERVER_TROUBLE = "Something went wrong on our side. Please try again.";

/** A refused combo call, with the server's own words and any figures it sent. */
export class ComboApiError extends Error {
  status: number;
  code?: string;
  data?: Record<string, unknown>;
  constructor(status: number, message: string, data?: Record<string, unknown>) {
    super(message);
    this.name = "ComboApiError";
    this.status = status;
    this.code = typeof data?.code === "string" ? data.code : undefined;
    this.data = data;
  }
}

async function readJson(res: Response): Promise<any> {
  return res.json().catch(() => null);
}

async function request<T>(path: string, init: Parameters<typeof apiFetch>[1] = {}): Promise<T> {
  let res: Response;
  try {
    res = await apiFetch(path, init);
  } catch {
    throw new ComboApiError(0, "We could not reach the store. Check your connection and try again.");
  }
  const body = await readJson(res);
  if (!res.ok) {
    // A busy or broken store (5xx) never shows its own words or a status number; a refusal (4xx) keeps the store's message.
    const message = res.status >= 500 ? SERVER_TROUBLE : (body && (body.message ?? body.error)) || SERVER_TROUBLE;
    throw new ComboApiError(res.status, message, body ?? undefined);
  }
  return body as T;
}

export interface SeenCartPayload {
  [k: string]: unknown;
}

export const comboApi = {
  list(kind?: string, size?: ComboSize): Promise<ComboCard[]> {
    const p = new URLSearchParams();
    if (kind) p.set("kind", kind);
    if (size) p.set("size", size);
    const q = p.toString();
    return request<ComboCard[]>(`/api/v1/combos${q ? `?${q}` : ""}`);
  },
  detail(slug: string): Promise<ComboDetail> {
    return request<ComboDetail>(`/api/v1/combos/${encodeURIComponent(slug)}`);
  },
  price(slug: string, lines: LineInput[]): Promise<ComboPriceResponse> {
    return request(`/api/v1/combos/${encodeURIComponent(slug)}/price`, { method: "POST", json: { lines } });
  },
  swaps(slug: string, productId: string, packQuantity?: number | null, comboItemId?: string | null): Promise<ComboSwap[]> {
    const p = new URLSearchParams({ productId });
    if (packQuantity) p.set("packQuantity", String(packQuantity));
    if (comboItemId) p.set("comboItemId", comboItemId);
    return request<ComboSwap[]>(`/api/v1/combos/${encodeURIComponent(slug)}/swaps?${p.toString()}`);
  },
  /** Cart calls answer with the whole cart. Guests are told apart by the session id header. */
  cartAdd(slug: string, lines?: LineInput[]): Promise<SeenCartPayload> {
    return request(`/api/v1/cart/combos`, { method: "POST", session: true, auth: true, json: lines && lines.length > 0 ? { slug, lines } : { slug } });
  },
  cartReplace(groupId: string, lines: LineInput[], seenVersion: number): Promise<SeenCartPayload> {
    return request(`/api/v1/cart/combos/${encodeURIComponent(groupId)}`, {
      method: "PUT", session: true, auth: true, json: { lines, seenVersion },
    });
  },
  cartRemove(groupId: string): Promise<SeenCartPayload> {
    return request(`/api/v1/cart/combos/${encodeURIComponent(groupId)}`, { method: "DELETE", session: true, auth: true });
  },
};

export { parseComboPriceConflict };
