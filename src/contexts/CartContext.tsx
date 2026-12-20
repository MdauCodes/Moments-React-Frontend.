import { createContext, useContext, useEffect, useMemo, useRef, useState, ReactNode } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/config/api";
import { useAuth } from "@/contexts/AuthContext";
import { metaAddComboToCart, metaAddToCart } from "@/lib/metaEvents";
import { recordAddedToCart } from "@/lib/engagementSignals";
import { googleAddComboToCart, googleAddToCart } from "@/lib/googleEvents";
import { comboApi, ComboApiError } from "@/services/comboApi";
import { rememberComboTotalSeen, sameLine, type ComboPriceResult, type LineInput } from "@/lib/combos";

export interface CartItem {
  id: string;
  productId: string;
  productName: string;
  primaryImageUrl: string;
  size: string;
  material: string;
  finish: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Optional variant selection — present when product has variants. */
  variantId?: string;
  variantLabel?: string;
  sku?: string;
  /** Pricing-tier (collection) selection. Null/undefined = individual units. */
  tierId?: string | null;
  collectionName?: string;
  collectionQuantity?: number;
  /** The product's raw unit name ("PKT", "PCS"), or null. Sent on combo lines by newer stores. */
  unit?: string | null;
  /** quantity * collectionQuantity (or quantity for individual units). */
  totalUnits?: number;
  /** Live from the server each time the cart is fetched, not from when the line was added. */
  stockStatus?: string;
  unitsInStock?: number | null;
  /** False when checkout would refuse this line (out of stock, removed, or more than is in stock). */
  purchasable?: boolean;
  /** Combo lines only: the slot of the combo this line fills, and the pack size (1 = single unit). */
  comboItemId?: string | null;
  packQuantity?: number | null;
}

/** A combo in the cart: one group with its lines. Every money figure is the server's. */
export interface ComboGroup {
  id: string;
  comboId: string;
  slug: string;
  name: string;
  pictureUrl: string | null;
  /** The number the next change must send back as seenVersion. */
  revision: number;
  comboVersion: number;
  /** The server says the offer on this combo changed since the customer last saw it. */
  offerChanged: boolean;
  /** False when the combo is no longer on offer. */
  available: boolean;
  /** Why the combo cannot be bought now (PACK_NO_LONGER_SOLD, OUT_OF_STOCK...), with the store's words. */
  unavailableReason: string | null;
  unavailableMessage: string | null;
  /** Names of products the combo goes without for now (never a stock number). */
  leftOut: string[];
  lines: CartItem[];
  result: ComboPriceResult | null;
}

export interface ComboCartOutcome {
  ok: boolean;
  /** The group was changed somewhere else; the cart now shows the latest. */
  stale?: boolean;
  /** Set with ok: true when the combo is in the cart but something needs the customer's attention. */
  note?: string;
  message?: string;
}

/** What to show in the just-added mini-cart (CartAddedSheet) — deliberately NOT the full merged
 *  CartItem (which reflects the line's new running total): a customer who already had 2 Cartons
 *  in cart and just added 1 more should see "1 Carton added", not "3 Cartons" masquerading as a
 *  single fresh add. `nonce` changes on every call so two identical adds in a row (same product,
 *  same tier) still each re-open the sheet — a referentially-fresh object alone isn't a reliable
 *  enough signal for a listener to key off. */
export interface LastAddedInfo {
  productName: string;
  primaryImageUrl: string;
  quantity: number;
  unitLabel: string;
  lineTotal: number;
  nonce: number;
}

interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  /** Plain lines plus the combos' total to pay. */
  cartTotal: number;
  /** Only the lines outside combos (promo codes and points apply to these only). */
  plainTotal: number;
  /** What a promo code may apply to: the server's promoEligibleSubtotal (the same base checkout uses). */
  promoEligibleSubtotal: number;
  /** What reward points can be spent against: the store's pointsEligibleAmount, else the lines outside combos (promoEligibleSubtotal). Combos never take points. */
  pointsEligibleAmount: number;
  combos: ComboGroup[];
  /** What the server says the combos cost: send it back at checkout as comboTotalShown. */
  comboTotal: number;
  /** sendLines: an editable combo, so the lines go with the add and the store checks them (the starting contents are not used). */
  addCombo: (slug: string, lines?: LineInput[], opts?: { sendLines?: boolean }) => Promise<ComboCartOutcome>;
  replaceComboLines: (groupId: string, lines: LineInput[]) => Promise<ComboCartOutcome>;
  removeCombo: (groupId: string) => Promise<ComboCartOutcome>;
  cartId: string | null;
  cartLoading: boolean;
  /** False until the store's own cart (with its combos) has answered, or failed. cartLoading clears earlier, after the local copy. */
  storeCartSynced?: boolean;
  /** True when the first read of the store's cart failed. Clears after a later read works. */
  storeCartFailed?: boolean;
  lastAdded: LastAddedInfo | null;
  addItem: (item: Omit<CartItem, "id" | "lineTotal">) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  /** Re-reads the cart from the server: current prices and stock, for the cart and checkout pages. */
  refreshCart: () => Promise<void>;
}

const CART_ID_KEY = "mpk_cart";
const CART_ITEMS_KEY = "mpk_cart_items";

const CartContext = createContext<CartContextValue | undefined>(undefined);

function genId() {
  return Math.random().toString(36).slice(2, 11);
}

/** Returns true only if the string is a standard UUID — i.e. came from the backend. */
function isBackendId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

/**
 * The one formula every cart-line total must agree on. `unitPrice` is always PER PIECE (see
 * cart.tsx's "per unit" label and its "per {collectionName}" = unitPrice * collectionQuantity
 * display, which this mirrors); for a tier/collection line, `collectionQuantity` is pieces per
 * pack and `quantity` is the number of packs, so the real total is quantity packs × pieces/pack ×
 * price/piece. For a plain individual sale, collectionQuantity is undefined and this reduces to
 * the previous quantity * unitPrice.
 */
function computeLineTotal(quantity: number, unitPrice: number, collectionQuantity?: number): number {
  const packSize = collectionQuantity && collectionQuantity > 0 ? collectionQuantity : 1;
  return quantity * unitPrice * packSize;
}

/** Reads the combo groups of a backend cart payload (empty when there are none). */
export function parseComboGroups(data: unknown): ComboGroup[] {
  if (!data || typeof data !== "object") return [];
  const raw = (data as Record<string, unknown>).combos;
  if (!Array.isArray(raw)) return [];
  return raw.map((g: any) => ({
    id: String(g.id),
    comboId: String(g.comboId ?? ""),
    slug: String(g.slug ?? ""),
    name: String(g.name ?? "Combo"),
    pictureUrl: g.pictureUrl ?? null,
    revision: Number(g.revision ?? 1),
    comboVersion: Number(g.comboVersion ?? 1),
    offerChanged: g.offerChanged === true,
    available: g.available !== false,
    unavailableReason: typeof g.unavailableReason === "string" ? g.unavailableReason : null,
    unavailableMessage: typeof g.unavailableMessage === "string" ? g.unavailableMessage : null,
    leftOut: Array.isArray(g.leftOut) ? g.leftOut.filter((x: unknown): x is string => typeof x === "string") : [],
    lines: parseBackendCart({ items: g.lines }) ?? [],
    result: (g.result as ComboPriceResult | null) ?? null,
  }));
}

/** Best-effort normalization of a backend cart payload into CartItem[]. */
function parseBackendCart(data: unknown): CartItem[] | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  const rawItems = (obj.items ?? obj.lineItems ?? obj.cartItems) as unknown;
  if (!Array.isArray(rawItems)) return null;
  const items: CartItem[] = [];
  for (const r of rawItems) {
    if (!r || typeof r !== "object") continue;
    const it = r as Record<string, any>;
    const quantity = Number(it.quantity ?? it.qty ?? 0);
    const unitPrice = Number(it.unitPrice ?? it.price ?? 0);
    const collectionQuantity = it.collectionQuantity != null ? Number(it.collectionQuantity) : undefined;
    items.push({
      id: String(it.id ?? it.itemId ?? genId()),
      productId: String(it.productId ?? it.product?.id ?? ""),
      productName: String(it.productName ?? it.product?.name ?? ""),
      primaryImageUrl: String(it.primaryImageUrl ?? it.product?.primaryImageUrl ?? it.imageUrl ?? ""),
      size: String(it.size ?? ""),
      material: String(it.material ?? ""),
      finish: String(it.finish ?? ""),
      quantity,
      unitPrice,
      lineTotal: Number(it.lineTotal ?? computeLineTotal(quantity, unitPrice, collectionQuantity)),
      variantId: it.variantId ?? undefined,
      variantLabel: it.variantLabel ?? undefined,
      sku: it.sku ?? undefined,
      tierId: it.tierId ?? null,
      collectionName: it.collectionName ?? undefined,
      collectionQuantity,
      unit: it.unit ?? undefined,
      totalUnits:
        it.totalUnits != null
          ? Number(it.totalUnits)
          : collectionQuantity != null
            ? quantity * collectionQuantity
            : quantity,
      stockStatus: it.stockStatus ?? undefined,
      unitsInStock: it.unitsInStock != null ? Number(it.unitsInStock) : null,
      purchasable: it.purchasable !== false,
      comboItemId: it.comboItemId ?? null,
      packQuantity: it.packQuantity != null ? Number(it.packQuantity) : null,
    });
  }
  return items;
}

/** Reports a combo that just went into the cart to Meta: its products with their pieces (packs times pack size),
 *  and the price the customer pays for the combo (the server's totalToPay; the lines' own total if that is missing). */
function reportComboAddToCart(group: ComboGroup) {
  recordAddedToCart();
  const total = group.result?.totalToPay;
  const value = Number.isFinite(total)
    ? Number(total)
    : group.lines.reduce((n, l) => n + l.lineTotal, 0);
  metaAddComboToCart({
    name: group.name,
    lines: group.lines.map((l) => ({
      productId: l.productId,
      quantity: l.quantity * (l.packQuantity || 1),
    })),
    value,
  });
  // Same moment for Google. Each line's price is its own cart line total spread over its pieces.
  googleAddComboToCart({
    name: group.name,
    lines: group.lines.map((l) => {
      const pieces = l.quantity * (l.packQuantity || 1);
      return {
        productId: l.productId,
        name: l.productName,
        price: pieces > 0 ? l.lineTotal / pieces : 0,
        quantity: pieces,
      };
    }),
    value,
  });
}

/** Told to the customer after a COMBO_GROUP_CHANGED 409 (the combo was changed in another tab or device first). */
export const STALE_COMBO_MESSAGE = "This combo was changed in another tab or on another device. Your cart has been reloaded with the latest, please check it and try again.";

function addedAsLines(g: ComboGroup): LineInput[] {
  return g.lines.map((l) => ({ comboItemId: l.comboItemId ?? null, productId: l.productId, packQuantity: l.packQuantity ?? l.collectionQuantity ?? 1, quantity: l.quantity }));
}

/** Same product and pack in each slot. */
function sameLines(a: LineInput[], b: LineInput[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...b];
  for (const l of a) {
    const i = left.findIndex((x) => (x.comboItemId ?? null) === (l.comboItemId ?? null) && sameLine(x, l) && x.quantity === l.quantity);
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}

/** How long the cart and checkout pages wait for the store's cart before offering Try again. */
export const STORE_CART_WAIT_MS = 12_000;

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [combos, setCombos] = useState<ComboGroup[]>([]);
  const [comboTotalServer, setComboTotalServer] = useState(0);
  // The server's own cartTotal and promoEligibleSubtotal, good only while `items` is the list they were read with.
  const [serverTotals, setServerTotals] = useState<{ items: CartItem[]; cartTotal: number; promoEligible: number; pointsEligible: number } | null>(null);
  const [lastAdded, setLastAdded] = useState<LastAddedInfo | null>(null);
  const [cartId, setCartId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [cartLoading, setCartLoading] = useState(true);
  const [storeCartSynced, setStoreCartSynced] = useState(false);
  const [storeCartFailed, setStoreCartFailed] = useState(false);
  // Counts the customer's own changes to the cart, so a slower, older read never undoes one (a removed combo coming back).
  const changes = useRef({ count: 0, pending: 0 });

  /** Runs one change to the store's cart. The answer must be shown inside `run`, before the change counts as finished. */
  async function changing<T>(run: () => Promise<T>): Promise<T> {
    changes.current.count++;
    changes.current.pending++;
    try {
      return await run();
    } finally {
      changes.current.count++;
      changes.current.pending--;
    }
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    let id: string | null = null;
    try {
      id = window.localStorage.getItem(CART_ID_KEY);
    } catch {
      /* storage unavailable */
    }
    if (!id) {
      id = genId();
      try {
        window.localStorage.setItem(CART_ID_KEY, id);
      } catch {
        // QuotaExceededError (phone low on storage) — the cart still works this session; the
        // id just isn't persisted, same graceful-degradation as the CART_ITEMS_KEY write below.
      }
    }
    setCartId(id);

    // 1) Hydrate immediately from localStorage so a reload never shows an empty cart.
    try {
      const stored = window.localStorage.getItem(CART_ITEMS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setItems(parsed);
        }
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
    setCartLoading(false);

  }, []);

  // 2) Best-effort backend sync. Waits for AuthContext's first check so the guest-only flag
  // (shop + staff session in shared cookies) is already decided: otherwise the staff account's
  // cart would be fetched/shown and local guest items pushed into it.
  const { authChecked } = useAuth();
  // The store's cart is read only after the sign-in check. If either hangs or never answers, stop waiting: the cart and checkout
  // pages then offer Try again instead of loading for ever. A late answer still fills the cart and clears this.
  useEffect(() => {
    if (storeCartSynced) return;
    const t = window.setTimeout(() => {
      setStoreCartFailed(true);
      setStoreCartSynced(true);
    }, STORE_CART_WAIT_MS);
    return () => window.clearTimeout(t);
  }, [storeCartSynced]);
  useEffect(() => {
    if (typeof window === "undefined" || !authChecked) return;
    let localItems: CartItem[] = [];
    try {
      const stored = window.localStorage.getItem(CART_ITEMS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) localItems = parsed;
      }
    } catch {
      /* ignore */
    }
    void (async () => {
      try {
        const at = changes.current.count;
        const res = await apiFetch("/api/v1/cart", { session: true, auth: true });
        if (!res.ok) {
          setStoreCartFailed(true);
          return;
        }
        const data = await res.json();
        setStoreCartFailed(false);
        const parsed = parseBackendCart(data);
        if (!parsed) return;
        const groups = parseComboGroups(data);
        if (parsed.length > 0 || groups.length > 0) {
          if (changes.current.count !== at) {
            // The cart was changed while this was on its way. No newer answer either: offer Try again, never an empty cart.
            if (!(await readAgain())) setStoreCartFailed(true);
            return;
          }
          setItems(parsed);
          applyCombos(data, parsed);
        } else if (localItems.length > 0) {
          // Counted as a change: a read meanwhile would see a half filled cart.
          await changing(async () => {
          for (const it of localItems) {
            try {
              await apiFetch("/api/v1/cart/items", {
                method: "POST",
                session: true,
                auth: true,
                json: {
                  productId: it.productId,
                  variantId: it.variantId,
                  tierId: it.tierId ?? null,
                  quantity: it.quantity,
                  size: it.size,
                  material: it.material,
                  finish: it.finish,
                },
              });
            } catch {
              /* keep going — local cart is preserved either way */
            }
          }
          });
        }
      } catch {
        setStoreCartFailed(true);
      } finally {
        setStoreCartSynced(true);
      }
    })();
  }, [authChecked]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_ITEMS_KEY, JSON.stringify(items));
    } catch {
      /* ignore */
    }
  }, [items, hydrated]);

  /** Takes the combo groups and their total from a server cart answer. */
  function applyCombos(data: unknown, itemsRead?: CartItem[] | null) {
    setStoreCartFailed(false); // the store answered with a cart
    const groups = parseComboGroups(data);
    setCombos(groups);
    const rec = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
    const t = Number(rec.comboTotal ?? 0);
    setComboTotalServer(groups.length > 0 && Number.isFinite(t) ? t : 0);
    const ct = rec.cartTotal == null ? NaN : Number(rec.cartTotal);
    const pe = rec.promoEligibleSubtotal == null ? NaN : Number(rec.promoEligibleSubtotal);
    const pt = rec.pointsEligibleAmount == null ? NaN : Number(rec.pointsEligibleAmount);
    setServerTotals(itemsRead && Number.isFinite(ct) && Number.isFinite(pe) ? { items: itemsRead, cartTotal: ct, promoEligible: pe, pointsEligible: Number.isFinite(pt) ? pt : pe } : null);
  }

  /** A combo call answered with the whole cart: show it. */
  function applyServerCart(data: unknown) {
    const parsed = parseBackendCart(data);
    if (parsed) setItems(parsed);
    applyCombos(data, parsed);
    // The customer just changed the cart and sees this answer. A plain re-read (checkout's) does not count as seen.
    const groups = parseComboGroups(data);
    const t = Number((data as Record<string, unknown> | null)?.comboTotal ?? NaN);
    rememberComboTotalSeen(groups.length > 0 && Number.isFinite(t) ? t : null);
  }

  const addItem: CartContextValue["addItem"] = (input) => {
    const collectionQuantity = input.collectionQuantity;
    const totalUnits =
      input.totalUnits ?? (collectionQuantity != null ? input.quantity * collectionQuantity : input.quantity);
    // The one place every add-to-cart entry point passes through (product page, quick-add,
    // configurator, wishlist, re-order) — so Meta's AddToCart is reported from here only.
    recordAddedToCart();
    metaAddToCart({
      productId: input.productId,
      name: input.productName,
      units: totalUnits,
      value: computeLineTotal(input.quantity, input.unitPrice, input.collectionQuantity),
    });
    googleAddToCart({
      productId: input.productId,
      name: input.productName,
      units: totalUnits,
      value: computeLineTotal(input.quantity, input.unitPrice, input.collectionQuantity),
    });
    setLastAdded({
      productName: input.productName,
      primaryImageUrl: input.primaryImageUrl,
      quantity: input.quantity,
      unitLabel: input.collectionName || (input.quantity === 1 ? "unit" : "units"),
      lineTotal: computeLineTotal(input.quantity, input.unitPrice, input.collectionQuantity),
      nonce: Date.now() + Math.random(),
    });
    setItems((prev) => {
      const idx = prev.findIndex(
        (it) =>
          it.productId === input.productId &&
          (it.variantId ?? "") === (input.variantId ?? "") &&
          (it.tierId ?? "") === (input.tierId ?? "") &&
          it.size === input.size &&
          it.material === input.material &&
          it.finish === input.finish,
      );
      if (idx >= 0) {
        const next = [...prev];
        const newQty = next[idx].quantity + input.quantity;
        const merged = {
          ...next[idx],
          quantity: newQty,
          lineTotal: computeLineTotal(newQty, next[idx].unitPrice, next[idx].collectionQuantity),
          totalUnits: next[idx].collectionQuantity != null ? newQty * (next[idx].collectionQuantity as number) : newQty,
        };
        next[idx] = merged;
        return next;
      }
      return [
        ...prev,
        {
          ...input,
          id: genId(),
          lineTotal: computeLineTotal(input.quantity, input.unitPrice, input.collectionQuantity),
          totalUnits,
        },
      ];
    });
    // Sync to backend and replace local state with backend response (which carries real UUIDs)
    void changing(() => apiFetch("/api/v1/cart/items", {
      method: "POST",
      session: true,
      auth: true,
      json: {
        productId: input.productId,
        variantId: input.variantId,
        tierId: input.tierId ?? null,
        // A null tierId on a line that actually reached addItem is always a deliberate "buy the
        // single unit" choice — every caller (PDP, configurator, quick-add) already picks between
        // the visible options before calling this, never falls back to it silently. The backend
        // needs that said explicitly (individual: true) to accept it on a product that also has
        // tiers — see CartService.validateTierSelection; previously a null tierId there was
        // rejected outright once a product had more than one way to buy (85 live products).
        individual: input.tierId ? undefined : true,
        quantity: input.quantity,
        size: input.size,
        material: input.material,
        finish: input.finish,
      },
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        applyServerCart(data);
      }))
      .catch(() => {
        /* keep local cart even if backend rejects */
      });
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    // Only call the backend if the id is a real UUID (confirmed by the server).
    // Local random ids (genId) mean the item was never persisted on the backend.
    if (!isBackendId(id)) return;
    void changing(async () => {
      try {
        const res = await apiFetch(`/api/v1/cart/items/${encodeURIComponent(id)}`, {
          method: "DELETE",
          session: true,
          auth: true,
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        applyServerCart(data);
      } catch {
        /* keep local state */
      }
    });
  };

  const updateQuantity = (id: string, quantity: number) => {
    // Unlike addItem (whose callers now all check stock before ever calling this), nothing
    // upstream of the cart page's own stepper checks quantity against available stock -- this
    // is genuinely the backend's call. Captured before the optimistic update so a rejection can
    // roll back to it precisely, rather than leaving the UI showing a quantity the server never
    // actually accepted (2026-09-27 fix -- this previously just gave up on !res.ok, silently
    // diverging from the server's real cart).
    const previous = items.find((it) => it.id === id)?.quantity;
    setItems((prev) =>
      prev.map((it) =>
        it.id === id ? { ...it, quantity, lineTotal: computeLineTotal(quantity, it.unitPrice, it.collectionQuantity) } : it,
      ),
    );
    // Only call the backend if the id is a real UUID from the server.
    if (!isBackendId(id)) return;
    void changing(async () => {
      try {
        const res = await apiFetch(`/api/v1/cart/items/${encodeURIComponent(id)}`, {
          method: "PUT",
          session: true,
          auth: true,
          json: { quantity },
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          toast.error(data?.message || "Couldn't update that quantity.");
          if (previous != null) {
            setItems((prev) =>
              prev.map((it) =>
                it.id === id
                  ? { ...it, quantity: previous, lineTotal: computeLineTotal(previous, it.unitPrice, it.collectionQuantity) }
                  : it,
              ),
            );
          }
          return;
        }
        const data = await res.json().catch(() => null);
        applyServerCart(data);
      } catch {
        /* keep local state -- a network hiccup, not a real rejection */
      }
    });
  };

  const clearCart = () => {
    setItems([]);
    setCombos([]);
    setComboTotalServer(0);
    setServerTotals(null);
    void changing(() => apiFetch("/api/v1/cart", {
      method: "DELETE",
      session: true,
      auth: true,
    })).catch(() => {
      /* keep local clear */
    });
  };

  // The cart loads once per visit, so a cart left open for a while would keep showing the price
  // and stock it loaded with. The server re-prices and re-checks stock on every read.
  const refreshCart = async () => {
    await readAgain();
  };

  /** Reads the store's cart and shows it, unless the customer changed the cart meanwhile. False: the store did not answer. */
  async function readAgain(): Promise<boolean> {
    for (let go = 0; go < 3; go++) {
      // A change on its way answers with the whole cart: let it finish before reading.
      for (let w = 0; w < 100 && changes.current.pending > 0; w++) await new Promise((done) => setTimeout(done, 100));
      const at = changes.current.count;
      const data = await readCart();
      if (data === undefined) return false;
      if (changes.current.count === at) {
        showReadCart(data);
        return true;
      }
    }
    return true; // still changing: every change shows its own answer
  }

  /** The store's cart as it is now, or undefined when it did not answer. */
  async function readCart(): Promise<unknown> {
    try {
      const res = await apiFetch("/api/v1/cart", { session: true, auth: true });
      return res.ok ? await res.json() : undefined;
    } catch {
      return undefined; // keep local state
    }
  }

  function showReadCart(data: unknown) {
    const parsed = parseBackendCart(data);
    const groups = parseComboGroups(data);
    const take = !!parsed && (parsed.length > 0 || groups.length > 0);
    if (take) setItems(parsed);
    applyCombos(data, take ? parsed : null);
  }

  /** Inside a change that the store refused: show what the store holds now. */
  async function showLatest() {
    const data = await readCart();
    if (data !== undefined) showReadCart(data);
  }

  const addCombo: CartContextValue["addCombo"] = (slug, lines, opts) => changing(async () => {
    const before = new Set(combos.map((g) => g.id));
    // Meta's AddToCart for a combo: sent once, only when the combo is in the cart, from the server's own answer.
    const reportAdded = (data: unknown) => {
      const groups = parseComboGroups(data).filter((g) => g.slug === slug);
      const group = groups.find((g) => !before.has(g.id)) ?? groups[groups.length - 1];
      if (group) reportComboAddToCart(group);
    };
    try {
      if (opts?.sendLines && lines && lines.length > 0) {
        const data = await comboApi.cartAdd(slug, lines);
        applyServerCart(data);
        reportAdded(data);
        return { ok: true };
      }
      const data = await comboApi.cartAdd(slug);
      applyServerCart(data);
      // The server adds the combo as staff made it. If the customer already swapped something, send that now.
      const added = parseComboGroups(data).find((g) => g.slug === slug && !before.has(g.id));
      if (added && lines && lines.length > 0 && !sameLines(addedAsLines(added), lines)) {
        try {
          const next = await comboApi.cartReplace(added.id, lines, added.revision);
          applyServerCart(next);
          reportAdded(next);
        } catch {
          // The combo is in the cart as staff made it but the customer's change did not save. Never leave that unsaid.
          try {
            applyServerCart(await comboApi.cartRemove(added.id));
            return { ok: false, message: "The combo was not added because your changes did not save. Please try again." };
          } catch {
            reportAdded(data);
            return { ok: true, note: "Combo added; the swap did not save, change it in your cart." };
          }
        }
        return { ok: true };
      }
      reportAdded(data);
      return { ok: true };
    } catch (e) {
      if (e instanceof ComboApiError && e.status === 409 && e.code === "COMBO_GROUP_CHANGED") {
        if (e.data?.cart) applyServerCart(e.data.cart);
        else await showLatest();
        return { ok: false, stale: true, message: STALE_COMBO_MESSAGE };
      }
      return { ok: false, message: e instanceof Error ? e.message : "Could not add the combo." };
    }
  });

  const replaceComboLines: CartContextValue["replaceComboLines"] = (groupId, lines) => changing(async () => {
    const group = combos.find((g) => g.id === groupId);
    if (!group) return { ok: false, message: "That combo is not in your cart any more." };
    try {
      applyServerCart(await comboApi.cartReplace(groupId, lines, group.revision));
      return { ok: true };
    } catch (e) {
      if (e instanceof ComboApiError && e.status === 409 && e.code === "COMBO_GROUP_CHANGED") {
        // Another tab changed this combo first: show the latest instead of overwriting it.
        if (e.data?.cart) applyServerCart(e.data.cart);
        else await showLatest();
        return { ok: false, stale: true, message: STALE_COMBO_MESSAGE };
      }
      return { ok: false, message: e instanceof Error ? e.message : "Could not change the combo." };
    }
  });

  const removeCombo: CartContextValue["removeCombo"] = (groupId) => changing(async () => {
    try {
      applyServerCart(await comboApi.cartRemove(groupId));
      return { ok: true };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : "Could not remove the combo." };
    }
  });

  const { itemCount, plainTotal, cartTotal, promoEligibleSubtotal, pointsEligibleAmount } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const it of items) {
      count += it.quantity;
      total += it.lineTotal;
    }
    // The server's figures while the lines are the ones it priced; the same sums from the lines once they are edited here.
    const fresh = serverTotals && serverTotals.items === items ? serverTotals : null;
    return {
      itemCount: count + combos.length,
      plainTotal: total,
      promoEligibleSubtotal: fresh ? fresh.promoEligible : total,
      pointsEligibleAmount: fresh ? fresh.pointsEligible : total,
      cartTotal: fresh ? fresh.cartTotal : total + comboTotalServer,
    };
  }, [items, combos, comboTotalServer, serverTotals]);

  return (
    <CartContext.Provider
      value={{
        items,
        itemCount,
        cartTotal,
        plainTotal,
        promoEligibleSubtotal,
        pointsEligibleAmount,
        combos,
        comboTotal: comboTotalServer,
        addCombo,
        replaceComboLines,
        removeCombo,
        cartId,
        cartLoading,
        storeCartSynced,
        storeCartFailed,
        lastAdded,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        refreshCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}

/** Like useCart, but null outside the cart provider (staff previews). */
export function useOptionalCart() {
  return useContext(CartContext) ?? null;
}
