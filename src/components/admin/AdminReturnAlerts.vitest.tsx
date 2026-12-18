import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";

const list = vi.fn();
vi.mock("@/services/adminResources", () => ({ adminResources: { notifications: { list: (...a: unknown[]) => list(...a) } } }));
let emit: () => void = () => {};
vi.mock("@/services/commerceApi", () => ({
  subscribeToAdminOrderEvents: (cb: () => void) => { emit = cb; return () => {}; },
}));
let manager = true;
vi.mock("@/contexts/AdminAuthContext", () => ({
  useAdminAuth: () => ({ isAuthenticated: true, user: null, hasPermission: (p: string) => manager && p === "ORDER_MANAGE_ALL" }),
}));
vi.mock("@/lib/serverTime", () => ({ serverNow: () => Date.now() }));

import { AdminReturnAlertsProvider, useAdminReturnAlerts } from "@/contexts/AdminReturnAlertsContext";

let api: ReturnType<typeof useAdminReturnAlerts>;
function Probe() { api = useAdminReturnAlerts(); return null; }

const note = (id: string, o: Record<string, unknown> = {}) => ({
  id, type: "REFUND_REQUESTED", title: "t", message: "m", read: false,
  createdAt: new Date().toISOString(), ...o,
});
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const mount = async () => { render(<AdminReturnAlertsProvider><Probe /></AdminReturnAlertsProvider>); await flush(); };
const refetch = async () => {
  vi.useFakeTimers();
  emit();
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  vi.useRealTimers();
};

beforeEach(() => { list.mockReset(); manager = true; });
afterEach(cleanup);

describe("AdminReturnAlertsProvider", () => {
  it("alerts on unread REFUND_REQUESTED only, not read, other types or old ones", async () => {
    list.mockResolvedValue({ content: [
      note("a"), note("b", { read: true }), note("c", { type: "NEW_ORDER" }),
      note("d", { createdAt: new Date(Date.now() - 25 * 3600_000).toISOString() }),
    ] });
    await mount();
    expect(api.returnAlerts.map((n) => n.id)).toEqual(["a"]);
  });

  it("alerts on unread ORDER_COMPLAINT too", async () => {
    list.mockResolvedValue({ content: [note("x", { type: "ORDER_COMPLAINT" }), note("y", { type: "ORDER_COMPLAINT", read: true })] });
    await mount();
    expect(api.returnAlerts.map((n) => n.id)).toEqual(["x"]);
  });

  it("alerts on unread CUSTOMER_REPLY too", async () => {
    list.mockResolvedValue({ content: [note("r", { type: "CUSTOMER_REPLY", title: "Customer replied: ORD-1" }), note("s", { type: "CUSTOMER_REPLY", read: true })] });
    await mount();
    expect(api.returnAlerts.map((n) => n.id)).toEqual(["r"]);
  });

  it("hides CUSTOMER_REPLY from staff without order management, keeping other alerts", async () => {
    manager = false;
    list.mockResolvedValue({ content: [note("r", { type: "CUSTOMER_REPLY" }), note("a")] });
    await mount();
    expect(api.returnAlerts.map((n) => n.id)).toEqual(["a"]);
  });

  it("does not alert twice for the same id", async () => {
    list.mockResolvedValue({ content: [note("a")] });
    await mount();
    await refetch();
    expect(api.returnAlerts).toHaveLength(1);
  });

  it("does not alert again after acknowledge, even after a remount", async () => {
    list.mockResolvedValue({ content: [note("a")] });
    await mount();
    act(() => api.acknowledgeReturns());
    expect(api.returnAlerts).toHaveLength(0);
    cleanup();
    await mount();
    expect(api.returnAlerts).toHaveLength(0);
  });

  it("alerts on a new id arriving later", async () => {
    list.mockResolvedValue({ content: [note("a")] });
    await mount();
    list.mockResolvedValue({ content: [note("a"), note("b")] });
    await refetch();
    expect(api.returnAlerts.map((n) => n.id)).toEqual(["a", "b"]);
  });
});
