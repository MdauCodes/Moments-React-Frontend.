import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() } }));
// the sign-in check never answers (store down or offline), so the first cart read never starts
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ authChecked: false, isAuthenticated: false, user: null }),
  getAccessToken: () => null,
}));
const store = vi.hoisted(() => ({ fetch: vi.fn(async () => new Response("{}", { status: 503 })) }));
vi.mock("@/config/api", async (orig) => ({ ...(await orig<typeof import("@/config/api")>()), apiFetch: store.fetch }));

import { CartProvider, STORE_CART_WAIT_MS, useCart } from "@/contexts/CartContext";

afterEach(() => { cleanup(); vi.useRealTimers(); window.localStorage.clear(); });

describe("when the store's cart never answers", () => {
  it("stops waiting and lets the customer try again, which clears it once the store is back", async () => {
    vi.useFakeTimers();
    const hook = renderHook(() => useCart(), { wrapper: ({ children }: { children: ReactNode }) => createElement(CartProvider, null, children) });
    expect(hook.result.current.storeCartSynced).toBe(false);
    act(() => { vi.advanceTimersByTime(STORE_CART_WAIT_MS + 10); });
    expect(hook.result.current.storeCartSynced).toBe(true);
    expect(hook.result.current.storeCartFailed).toBe(true);

    vi.useRealTimers();
    store.fetch.mockImplementation(async () => new Response(JSON.stringify({ items: [], combos: [], comboTotal: 0 }), { status: 200 }));
    await act(async () => { await hook.result.current.refreshCart(); });
    expect(hook.result.current.storeCartFailed).toBe(false);
  });
});
