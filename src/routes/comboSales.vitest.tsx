import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.setConfig({ testTimeout: 30000 });
vi.mock("@/layouts/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn(), message: vi.fn() },
}));
vi.mock("@/services/adminApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/adminApi")>("@/services/adminApi");
  const call = async (path: string, init?: RequestInit) => {
    const res = await fetch(path, init);
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      throw new actual.ApiError({ status: res.status, message: b.message });
    }
    return res.json();
  };
  return { ...actual, adminJson: call, adminFetch: fetch };
});

import SalesPage from "./_adminAuth.admin.combos.sales";

const stats = (over: Record<string, unknown> = {}) => ({
  timesBought: 4,
  combosSold: 5,
  sales: 12500,
  customerSaved: 900,
  momentsGot: 3100,
  momentsGotPercent: 24.8,
  costMissingLines: 0,
  views: 100,
  addedToCart: 10,
  checkoutRate: 40,
  averageOrder: 3125,
  ...over,
});
const row = (over: Record<string, unknown> = {}) => ({
  ...stats(),
  comboId: "c1",
  name: "Cafe pack",
  slug: "cafe",
  kind: "Cafe",
  status: "ON",
  swapsUsed: 2,
  topSwaps: [{ productName: "Glass cup", times: 2 }],
  ...over,
});
function response(over: Record<string, unknown> = {}) {
  return {
    from: "2026-11-15",
    to: "2026-12-14",
    costNote: "Moments got uses today's buying cost of each product.",
    viewsNote: "Page views are kept for 90 days.",
    totals: stats(),
    combos: [
      row(),
      row({
        comboId: "c2",
        name: "Christmas Gift Box",
        kind: "Christmas",
        sales: 4000,
        momentsGot: null,
        momentsGotPercent: null,
      }),
    ],
    days: [
      { date: "2026-12-13", sales: 0, orders: 0 },
      { date: "2026-12-14", sales: 12500, orders: 4 },
    ],
    topComboDays: [
      {
        comboId: "c1",
        name: "Cafe pack",
        points: [
          { date: "2026-12-13", sales: 0 },
          { date: "2026-12-14", sales: 12500 },
        ],
      },
    ],
    ...over,
  };
}

const calls: string[] = [];
function mockFetch(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify(body), { status });
    }),
  );
}
const renderPage = () =>
  render(
    <MemoryRouter>
      <SalesPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  calls.length = 0;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Combo sales page", () => {
  it("shows numbers from the response and the notes", async () => {
    mockFetch(response());
    renderPage();
    await screen.findByText("Page views are kept for 90 days.");
    expect(within(screen.getByTestId("tile-Times bought")).getByText("4")).toBeTruthy();
    expect(within(screen.getByTestId("tile-Sales")).getByText(/12,500/)).toBeTruthy();
    expect(within(screen.getByTestId("tile-Moments got")).getByText(/24\.8%/)).toBeTruthy();
    expect(within(screen.getByTestId("tile-Checkout rate")).getByText("40%")).toBeTruthy();
    expect(screen.getByText(/today's buying cost/)).toBeTruthy();
    expect(calls[0]).toMatch(
      /\/api\/v1\/admin\/combo-analytics\?from=\d{4}-\d\d-\d\d&to=\d{4}-\d\d-\d\d/,
    );
  });

  it("shows the empty state", async () => {
    mockFetch(response({ combos: [], totals: stats({ timesBought: 0, sales: 0 }) }));
    renderPage();
    await screen.findByText("No combo sales in these dates.");
  });

  it("shows an error with a retry", async () => {
    mockFetch({ message: "Nope" }, 500);
    renderPage();
    const retry = await screen.findByRole("button", { name: "Try again" });
    mockFetch(response());
    fireEvent.click(retry);
    await screen.findByTestId("tile-Sales");
  });

  it("refetches with new dates when the choice changes", async () => {
    mockFetch(response());
    renderPage();
    await screen.findByTestId("tile-Sales");
    const first = calls[0];
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    await waitFor(() => expect(calls.length).toBe(2));
    const u = new URL(calls[1], "http://x");
    expect(u.searchParams.get("from")).toBe(u.searchParams.get("to"));
    expect(calls[1]).not.toBe(first);
  });

  it("puts the Christmas combo first and highlights it", async () => {
    mockFetch(
      response({
        combos: [row(), row({ comboId: "c2", name: "Christmas Gift Box", kind: "Christmas" })],
      }),
    );
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T10:00:00"));
    try {
      renderPage();
      await screen.findByTestId("tile-Sales");
      fireEvent.click(screen.getByRole("tab", { name: "Each combo" }));
      const rows = screen.getAllByTestId("combo-sales-row");
      expect(rows[0].textContent).toContain("Christmas Gift Box");
      expect(rows[0].getAttribute("data-christmas")).toBe("yes");
      expect(rows[1].getAttribute("data-christmas")).toBe("no");
    } finally {
      vi.useRealTimers();
    }
  });
});
