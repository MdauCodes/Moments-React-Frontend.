import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() },
}));
const pixel = vi.hoisted(() => ({ trackMeta: vi.fn() }));
vi.mock("@/lib/metaPixel", async (orig) => ({
  ...(await orig<typeof import("@/lib/metaPixel")>()),
  trackMeta: pixel.trackMeta,
}));
const api = vi.hoisted(() => ({ cartAdd: vi.fn(), cartReplace: vi.fn(), cartRemove: vi.fn() }));
vi.mock("@/services/comboApi", async (orig) => ({
  ...(await orig<typeof import("@/services/comboApi")>()),
  comboApi: api,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ authChecked: true, isAuthenticated: false, user: null }),
  getAccessToken: () => null,
}));
vi.mock("@/config/api", async (orig) => ({
  ...(await orig<typeof import("@/config/api")>()),
  apiFetch: vi.fn(async () => new Response("{}", { status: 404 })),
}));

import { ComboApiError } from "@/services/comboApi";
import { CartProvider, useCart } from "@/contexts/CartContext";
import { isTrackedPath } from "@/lib/metaPixel";

const CUP = "11111111-1111-4111-8111-111111111111";
const LID = "22222222-2222-4222-8222-222222222222";
const SLEEVE = "33333333-3333-4333-8333-333333333333";

const line = (
  productId: string,
  quantity: number,
  packQuantity: number,
  lineTotal: number,
  comboItemId = productId,
) => ({
  id: `l-${productId}-${quantity}`,
  productId,
  productName: "x",
  quantity,
  unitPrice: lineTotal / quantity,
  lineTotal,
  comboItemId,
  packQuantity,
});
const cartWith = (groups: unknown[]) => ({ items: [], combos: groups, comboTotal: 0 });
const group = (id: string, lines: unknown[], totalToPay: number | null) => ({
  id,
  comboId: "c1",
  slug: "cafe",
  name: "Cafe starter",
  revision: 1,
  comboVersion: 1,
  lines,
  result: totalToPay == null ? null : { totalToPay },
});

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(CartProvider, null, children);
const addToCartCalls = () => pixel.trackMeta.mock.calls.filter((c) => c[0] === "AddToCart");

async function setup() {
  const hook = renderHook(() => useCart(), { wrapper });
  await waitFor(() => expect(hook.result.current.storeCartSynced).toBe(true));
  pixel.trackMeta.mockClear();
  return hook;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("adding a combo reports one Meta AddToCart", () => {
  it("sends every product id, the pieces of each and the combo price the customer pays, in KES", async () => {
    api.cartAdd.mockResolvedValue(
      cartWith([
        group(
          "g1",
          [line(CUP, 2, 50, 600), line(LID, 1, 100, 300), line(CUP, 1, 1, 20, "i3")],
          810,
        ),
      ]),
    );
    const { result } = await setup();
    let out: Awaited<ReturnType<typeof result.current.addCombo>> | undefined;
    await act(async () => {
      out = await result.current.addCombo("cafe");
    });
    expect(out?.ok).toBe(true);
    const calls = addToCartCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0][1]).toEqual({
      content_type: "product",
      content_ids: [CUP, LID],
      content_name: "Cafe starter",
      contents: [
        { id: CUP, quantity: 101 },
        { id: LID, quantity: 100 },
      ],
      num_items: 201,
      value: 810,
      currency: "KES",
    });
  });

  it("reports only the new combo when the same combo is already in the cart", async () => {
    const old = group("g0", [line(SLEEVE, 1, 1, 50)], 50);
    api.cartAdd.mockResolvedValueOnce(cartWith([old]));
    const { result } = await setup();
    await act(async () => {
      await result.current.addCombo("cafe");
    });
    pixel.trackMeta.mockClear();
    api.cartAdd.mockResolvedValueOnce(cartWith([old, group("g1", [line(CUP, 1, 1, 100)], 90)]));
    await act(async () => {
      await result.current.addCombo("cafe");
    });
    const calls = addToCartCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0][1]).toMatchObject({ content_ids: [CUP], value: 90 });
  });

  it("after a swap, reports what is in the cart once, with the new price", async () => {
    api.cartAdd.mockResolvedValue(cartWith([group("g1", [line(CUP, 1, 1, 100, "i1")], 90)]));
    api.cartReplace.mockResolvedValue(cartWith([group("g1", [line(LID, 2, 1, 200, "i1")], 170)]));
    const { result } = await setup();
    await act(async () => {
      await result.current.addCombo("cafe", [
        { comboItemId: "i1", productId: LID, quantity: 2, packQuantity: 1 },
      ]);
    });
    const calls = addToCartCalls();
    expect(calls).toHaveLength(1);
    expect(calls[0][1]).toMatchObject({
      content_ids: [LID],
      contents: [{ id: LID, quantity: 2 }],
      value: 170,
    });
  });

  it("sends nothing when the add fails", async () => {
    api.cartAdd.mockRejectedValue(new ComboApiError(400, "Out of stock"));
    const { result } = await setup();
    let out: Awaited<ReturnType<typeof result.current.addCombo>> | undefined;
    await act(async () => {
      out = await result.current.addCombo("cafe");
    });
    expect(out?.ok).toBe(false);
    expect(addToCartCalls()).toHaveLength(0);
  });

  it("sends nothing when the swap did not save and the combo was taken back out", async () => {
    api.cartAdd.mockResolvedValue(cartWith([group("g1", [line(CUP, 1, 1, 100, "i1")], 90)]));
    api.cartReplace.mockRejectedValue(new Error("no"));
    api.cartRemove.mockResolvedValue(cartWith([]));
    const { result } = await setup();
    let out: Awaited<ReturnType<typeof result.current.addCombo>> | undefined;
    await act(async () => {
      out = await result.current.addCombo("cafe", [
        { comboItemId: "i1", productId: LID, quantity: 2, packQuantity: 1 },
      ]);
    });
    expect(out?.ok).toBe(false);
    expect(addToCartCalls()).toHaveLength(0);
  });

  it("staff and admin pages are never tracked (trackMeta skips them)", () => {
    expect(isTrackedPath("/admin/combos")).toBe(false);
    expect(isTrackedPath("/staff")).toBe(false);
    expect(isTrackedPath("/combos/cafe")).toBe(true);
  });
});
