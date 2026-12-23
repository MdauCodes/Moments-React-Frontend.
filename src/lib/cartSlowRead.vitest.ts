import { createElement, type ReactNode } from "react";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ cartAdd: vi.fn(), cartReplace: vi.fn(), cartRemove: vi.fn() }));
vi.mock("@/services/comboApi", async (orig) => ({ ...(await orig<typeof import("@/services/comboApi")>()), comboApi: api }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ authChecked: true, isAuthenticated: false, user: null }),
  getAccessToken: () => null,
}));
const net = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/config/api", async (orig) => ({ ...(await orig<typeof import("@/config/api")>()), apiFetch: net.apiFetch }));

import { CartProvider, useCart } from "@/contexts/CartContext";

const full = {
  items: [], comboTotal: 100, cartTotal: 100,
  combos: [{ id: "g1", comboId: "c1", slug: "cafe", name: "Cafe starter", revision: 1, comboVersion: 1, result: { totalToPay: 100 },
    lines: [{ id: "l1", productId: "p1", productName: "Cup", quantity: 1, unitPrice: 100, lineTotal: 100, comboItemId: "i1", packQuantity: 1 }] }],
};
const empty = { items: [], combos: [], comboTotal: 0, cartTotal: 0 };
const answer = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
const wrapper = ({ children }: { children: ReactNode }) => createElement(CartProvider, null, children);

beforeEach(() => { localStorage.clear(); net.apiFetch.mockReset(); api.cartRemove.mockReset(); });
afterEach(cleanup);

async function openCart() {
  net.apiFetch.mockImplementationOnce(async () => answer(full));
  const hook = renderHook(() => useCart(), { wrapper });
  await waitFor(() => expect(hook.result.current.combos).toHaveLength(1));
  return hook;
}

it("a slow older read never brings a removed combo back", async () => {
  const { result } = await openCart();
  let slow!: (r: Response) => void;
  net.apiFetch.mockImplementationOnce(() => new Promise<Response>((r) => { slow = r; }));
  net.apiFetch.mockImplementation(async () => answer(empty));
  let reading!: Promise<void>;
  act(() => { reading = result.current.refreshCart(); });
  api.cartRemove.mockResolvedValue(empty);
  await act(async () => { await result.current.removeCombo("g1"); });
  expect(result.current.combos).toHaveLength(0);
  await act(async () => { slow(answer(full)); await reading; });
  expect(result.current.combos).toHaveLength(0);
});

it("a read without any change in between is shown, and a refused removal keeps the combo and says why", async () => {
  const { result } = await openCart();
  net.apiFetch.mockImplementation(async () => answer(full));
  await act(async () => { await result.current.refreshCart(); });
  expect(result.current.combos).toHaveLength(1);
  api.cartRemove.mockRejectedValue(new Error("No connection"));
  let out: unknown;
  await act(async () => { out = await result.current.removeCombo("g1"); });
  expect(out).toEqual({ ok: false, message: "No connection" });
  expect(result.current.combos).toHaveLength(1);
});

it("a first read overtaken by a change that fails, with no newer answer, offers Try again instead of an empty cart", async () => {
  let first!: (r: Response) => void;
  net.apiFetch.mockImplementationOnce(() => new Promise<Response>((r) => { first = r; }));
  net.apiFetch.mockImplementation(async () => { throw new Error("offline"); });
  const { result } = renderHook(() => useCart(), { wrapper });
  await waitFor(() => expect(first).toBeTypeOf("function"));
  api.cartAdd.mockRejectedValue(new Error("offline"));
  await act(async () => { await result.current.addCombo("cafe"); });
  await act(async () => { first(answer(full)); });
  await waitFor(() => expect(result.current.storeCartSynced).toBe(true));
  expect(result.current.storeCartFailed).toBe(true);
});

const line = {
  id: "00000000-0000-4000-8000-000000000001", productId: "cup", productName: "Cup",
  primaryImageUrl: "", size: "", material: "", finish: "", quantity: 1,
  unitPrice: 5, collectionQuantity: 10, totalUnits: 10, lineTotal: 50,
};

it("a refused add never announces success and an empty read clears old lines", async () => {
  const { result } = await openCart();
  net.apiFetch.mockResolvedValueOnce(new Response("{}", { status: 409 })).mockResolvedValueOnce(answer(empty));
  await act(async () => { expect(await result.current.addItem(line)).toBe(false); });
  expect(result.current.lastAdded).toBeNull();
  expect(result.current.items).toEqual([]);
});

it("keeps confirmed pack counts on failed delete and offline edit, then accepts an empty retry", async () => {
  const cart = { ...empty, items: [line], cartTotal: 50 };
  net.apiFetch.mockResolvedValueOnce(answer(cart));
  const { result } = renderHook(() => useCart(), { wrapper });
  await waitFor(() => expect(result.current.items).toHaveLength(1));
  net.apiFetch.mockResolvedValueOnce(new Response("{}", { status: 409 })).mockResolvedValueOnce(answer(cart));
  await act(async () => { result.current.removeItem(line.id); });
  expect(result.current.items).toHaveLength(1);
  net.apiFetch.mockRejectedValueOnce(Error("offline")).mockRejectedValueOnce(Error("offline"));
  await act(async () => { result.current.updateQuantity(line.id, 3); });
  expect(result.current.items[0]).toMatchObject({ quantity: 1, totalUnits: 10, lineTotal: 50 });
  expect(result.current.storeCartFailed).toBe(true);
  net.apiFetch.mockResolvedValueOnce(answer(empty));
  await act(async () => { await result.current.refreshCart(); });
  expect(result.current.items).toEqual([]);
  expect(result.current.storeCartFailed).toBe(false);
});
