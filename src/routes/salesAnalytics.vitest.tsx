import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const auth = { user: { staffRole: "SUPER_ADMIN" } as unknown };
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/layouts/AdminLayout", () => ({ AdminLayout: ({ children, onReload }: { children: React.ReactNode; onReload?: () => void }) => <div><button onClick={onReload}>Reload</button>{children}</div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("recharts", async () => {
  // jsdom has no layout, so charts are drawn as plain markers the tests can count.
  const passthrough = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const none = () => null;
  return {
    ResponsiveContainer: passthrough, LineChart: ({ data }: { data: unknown[] }) => <div data-testid="line-chart" data-points={data.length} />,
    BarChart: ({ data }: { data: unknown[] }) => <div data-testid="bar-chart" data-points={data.length} />,
    ComposedChart: ({ data }: { data: unknown[] }) => <div data-testid="revenue-chart" data-points={data.length} />,
    Line: none, Bar: none, XAxis: none, YAxis: none, CartesianGrid: none, Tooltip: none, Legend: none,
  };
});

vi.mock("@/services/salesAnalyticsApi", async () => {
  const actual = await vi.importActual<typeof import("@/services/salesAnalyticsApi")>("@/services/salesAnalyticsApi");
  return { ...actual, salesApi: { status: vi.fn(), trend: vi.fn(), products: vi.fn(), stock: vi.fn(), delivery: vi.fn(), revenue: vi.fn(), costs: vi.fn(), addCost: vi.fn(), updateCost: vi.fn(), removeCost: vi.fn(), categories: vi.fn(), addCategory: vi.fn() } };
});

import Page from "./_adminAuth.admin.analytics.sales";
import { salesApi, SalesSwitchedOffError } from "@/services/salesAnalyticsApi";
import { SalesSwitchCard } from "@/components/admin/sales/SalesSwitchCard";
import { adminResources } from "@/services/adminResources";

const api = salesApi as unknown as Record<string, ReturnType<typeof vi.fn>>;
const status = (over = {}) => ({ enabled: true, canView: true, canSeeRevenue: true, canManageCosts: true, ...over });

const trend = {
  by: "day", from: "2026-11-10", to: "2026-12-09",
  points: [
    { start: "2026-12-01", value: 1000, orders: 2, valuePerOrder: 500 },
    { start: "2026-12-02", value: 0, orders: 0, valuePerOrder: null },
  ],
  total: { value: 1000, orders: 2, valuePerOrder: 500 },
  previous: { from: "2026-10-10", to: "2026-11-09", value: 500, orders: 4, valuePerOrder: 125 },
};
const month = (m: string, over = {}) => ({
  month: m, revenue: 10000, orders: 5, costOfGoods: 4000, costOfGoodsComplete: true, missingCostProducts: [],
  costs: 1500, costsEntered: true, costsByCategory: [], left: 4500, ...over,
});
const cats = [{ id: "c1", name: "Rent", sortOrder: 1, active: true }, { id: "c2", name: "Utilities", sortOrder: 2, active: true }];
const cost = { id: "k1", month: "2026-12-01", categoryId: "c1", categoryName: "Rent", amount: 1500, note: "shop", createdBy: "Wanjiru", createdAt: "2026-12-02T10:00:00Z" };

function open() {
  return render(<MemoryRouter><Page /></MemoryRouter>);
}

beforeEach(() => {
  auth.user = { staffRole: "SUPER_ADMIN" };
  for (const k of Object.keys(api)) api[k].mockReset();
  api.status.mockResolvedValue(status());
  api.trend.mockResolvedValue(trend);
  api.products.mockResolvedValue({ items: [] });
  api.stock.mockResolvedValue({ inStock: 0, low: 0, out: 0, items: [] });
  api.delivery.mockResolvedValue({ modes: [], months: [] });
  api.revenue.mockResolvedValue({ months: [month("2026-11"), month("2026-12", { costsEntered: false, costs: 0 })], total: { revenue: 20000, costOfGoods: 8000, costs: 1500, left: 9000 } });
  api.costs.mockResolvedValue([]);
  api.categories.mockResolvedValue(cats);
});
afterEach(() => { cleanup(); });

const goTab = async (name: string) => { fireEvent.click(await screen.findByRole("tab", { name })); };

describe("switch and permissions", () => {
  it("shows the page blurred under Coming soon when it is off for this person", async () => {
    auth.user = { staffRole: "ADMIN" };
    api.status.mockResolvedValue(status({ enabled: false, canView: false, canSeeRevenue: false, canManageCosts: false }));
    open();
    expect(await screen.findByText("Coming soon")).toBeTruthy();
    expect(api.trend).not.toHaveBeenCalled();
    expect(screen.queryByRole("tab", { name: "Trends" })).toBeNull();
  });

  it("lets a Super Admin in while it is off, with a plain note", async () => {
    api.status.mockResolvedValue(status({ enabled: false }));
    open();
    expect(await screen.findByTestId("switched-off-note")).toHaveProperty("textContent", "Switched off: only Super Admins see this page");
    expect(await screen.findByTestId("tile-value")).toBeTruthy();
    expect(screen.queryByText("Coming soon")).toBeNull();
  });

  it("turns into Coming soon when a call answers switched off", async () => {
    api.trend.mockRejectedValue(new SalesSwitchedOffError());
    open();
    expect(await screen.findByText("Coming soon")).toBeTruthy();
  });

  it("hides the Revenue tab without Revenue view", async () => {
    api.status.mockResolvedValue(status({ canSeeRevenue: false, canManageCosts: false }));
    open();
    await screen.findByRole("tab", { name: "Trends" });
    expect(screen.queryByRole("tab", { name: "Revenue" })).toBeNull();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Trends", "Products", "Stock", "Delivery"]);
  });

  it("says plainly when the person has no permission", async () => {
    const { ApiError } = await import("@/services/adminApi");
    api.status.mockRejectedValue(new ApiError({ status: 403, code: "ACCESS_DENIED" }));
    open();
    expect(await screen.findByText("You do not have permission to see this page.")).toBeTruthy();
  });

  it("the reload button loads the figures again", async () => {
    open();
    await screen.findByTestId("tile-value");
    const before = api.trend.mock.calls.length;
    fireEvent.click(screen.getByText("Reload"));
    await waitFor(() => expect(api.trend.mock.calls.length).toBeGreaterThan(before));
  });
});

describe("Trends", () => {
  it("shows three tiles with the change, three charts and a table view", async () => {
    open();
    expect((await screen.findByTestId("tile-value")).textContent).toContain("KES 1,000");
    expect(screen.getByTestId("tile-value").textContent).toContain("100% up on the period before");
    expect(screen.getByTestId("tile-orders").textContent).toContain("50% down");
    expect(screen.getByTestId("tile-vpo").textContent).toContain("KES 500");
    expect(screen.getAllByTestId("line-chart")).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Show as table" }));
    const t = screen.getByRole("table");
    expect(within(t).getByText("1 Dec")).toBeTruthy();
    expect(within(t).getByText("No orders yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeTruthy();
  });

  it("asks the store for the picked grouping", async () => {
    open();
    await screen.findByTestId("tile-value");
    fireEvent.click(screen.getByRole("button", { name: "By month" }));
    await waitFor(() => expect(api.trend).toHaveBeenLastCalledWith(expect.any(String), expect.any(String), "month"));
  });

  it("offers a retry when the figures cannot load", async () => {
    api.trend.mockRejectedValueOnce(new Error("offline"));
    open();
    expect(await screen.findByText(/could not be loaded/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("tile-value")).toBeTruthy();
  });
});

describe("Products", () => {
  it("ranks products and combos with units and orders, and opens a product", async () => {
    api.products.mockResolvedValue({ items: [
      { kind: "PRODUCT", id: "p1", name: "Gift box", units: 12, orders: 5, value: 24000 },
      { kind: "COMBO", id: "cb1", name: "Cafe starter", units: 2, orders: 2, value: 9000 },
    ] });
    open();
    await goTab("Products");
    const rows = await screen.findAllByTestId("product-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("KES 24,000");
    expect(rows[0].textContent).toContain("12 units");
    expect(rows[0].textContent).toContain("5 orders");
    expect(within(rows[0]).getByRole("link", { name: "Open product Gift box" }).getAttribute("href")).toBe("/admin/products/p1");
    expect(within(rows[1]).queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "By units" }));
    await waitFor(() => expect(api.products).toHaveBeenLastCalledWith(expect.any(String), expect.any(String), "units", 20));
  });
});

describe("Stock", () => {
  const items = [
    { productId: "a", name: "Idle box", stockCount: 40, lowStockThreshold: 5, unitsSold30d: 0, perWeek: 0, weeksLeft: null },
    { productId: "b", name: "Short box", stockCount: 4, lowStockThreshold: 5, unitsSold30d: 30, perWeek: 7, weeksLeft: 0.6 },
    { productId: "c", name: "Gone box", stockCount: 0, lowStockThreshold: 5, unitsSold30d: 10, perWeek: 2.3, weeksLeft: 0 },
  ];
  it("shows tiles, weeks left, Not selling, filters and Open product", async () => {
    api.stock.mockResolvedValue({ inStock: 2, low: 1, out: 1, items });
    open();
    await goTab("Stock");
    expect((await screen.findByTestId("tile-low")).textContent).toContain("1");
    const names = () => screen.getAllByRole("row").slice(1).map((r) => r.children[0].textContent);
    expect(names()).toEqual(["Gone box", "Short box", "Idle box"]);
    expect(screen.getByText("Not selling")).toBeTruthy();
    expect(screen.getByText("0.6")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Low" }));
    expect(names()).toEqual(["Short box"]);
    fireEvent.click(screen.getByRole("button", { name: "Out of stock" }));
    expect(names()).toEqual(["Gone box"]);
    expect(screen.getByRole("link", { name: "Open product Gone box" }).getAttribute("href")).toBe("/admin/products/c");
  });
});

describe("Delivery", () => {
  it("shows all three modes and the monthly mix, with a table view", async () => {
    api.delivery.mockResolvedValue({
      modes: [{ mode: "PICKUP", orders: 6, value: 12000, sharePercent: 60 }, { mode: "MANUAL_DELIVERY", orders: 4, value: 8000, sharePercent: 40 }],
      months: [{ month: "2026-12", counts: { PICKUP: 6, MANUAL_DELIVERY: 4, TUMABODA_DELIVERY: 0 } }],
    });
    open();
    await goTab("Delivery");
    const rows = await screen.findAllByTestId("mode-row");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Pickup"), expect.stringContaining("Delivery by Moments"), expect.stringContaining("TumaBoda"),
    ]);
    expect(rows[0].textContent).toContain("60% of orders");
    expect(rows[2].textContent).toContain("0 orders");
    expect(screen.getByTestId("bar-chart")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show as table" }));
    expect(within(screen.getByRole("table")).getByText("Dec 2026")).toBeTruthy();
  });
});

describe("Revenue", () => {
  it("shows the plain words, never zero for a month without costs, and a running total", async () => {
    open();
    await goTab("Revenue");
    expect(await screen.findByText(/It is not profit after tax/)).toBeTruthy();
    expect(screen.getByTestId("revenue-chart")).toBeTruthy();
    const rows = screen.getAllByRole("row");
    const dec = rows.find((r) => r.textContent?.startsWith("Dec 2026"))!;
    expect(dec.textContent).toContain("No costs entered yet");
    expect(dec.textContent).not.toContain("KES 0");
    const nov = rows.find((r) => r.textContent?.startsWith("Nov 2026"))!;
    expect(nov.textContent).toContain("KES 4,500");
    expect(api.revenue).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}$/), expect.stringMatching(/^\d{4}-\d{2}$/));
  });

  it("names products without a cost price and shows cost of goods as not known", async () => {
    api.revenue.mockResolvedValue({ months: [month("2026-12", { costOfGoodsComplete: false, costOfGoods: 0, missingCostProducts: [{ productId: "p9", name: "Ribbon", units: 7 }] })], total: { revenue: 0, costOfGoods: 0, costs: 0, left: 0 } });
    open();
    await goTab("Revenue");
    const box = await screen.findByTestId("missing-cost");
    expect(box.textContent).toContain("Cost price missing for 1 product sold");
    expect(within(box).getByRole("link", { name: "Open product Ribbon" }).getAttribute("href")).toBe("/admin/products/p9");
    expect(screen.getAllByText("Not known").length).toBeGreaterThan(0);
  });

  it("says no costs entered yet for the month list", async () => {
    open();
    await goTab("Revenue");
    expect((await screen.findByTestId("no-costs")).textContent).toContain("No costs entered yet");
  });

  it("adds a cost; on failure keeps what was typed and offers a retry", async () => {
    api.addCost.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ...cost });
    open();
    await goTab("Revenue");
    fireEvent.click(await screen.findByRole("button", { name: "Add a cost" }));
    const form = screen.getByRole("form", { name: "Add a cost" });
    fireEvent.change(within(form).getByLabelText("Category"), { target: { value: "c1" } });
    fireEvent.change(within(form).getByLabelText("Amount in KES"), { target: { value: "1,500" } });
    fireEvent.change(within(form).getByLabelText(/Note/), { target: { value: "shop rent" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save cost" }));
    expect(await within(form).findByText(/What you typed is still here/)).toBeTruthy();
    expect((within(form).getByLabelText("Amount in KES") as HTMLInputElement).value).toBe("1,500");
    expect((within(form).getByLabelText(/Note/) as HTMLInputElement).value).toBe("shop rent");
    fireEvent.click(within(form).getByRole("button", { name: "Try saving again" }));
    await waitFor(() => expect(screen.queryByRole("form", { name: "Add a cost" })).toBeNull());
    expect(api.addCost).toHaveBeenLastCalledWith({ month: expect.any(String), categoryId: "c1", amount: 1500, note: "shop rent" });
  });

  it("checks the form before saving", async () => {
    open();
    await goTab("Revenue");
    fireEvent.click(await screen.findByRole("button", { name: "Add a cost" }));
    fireEvent.click(screen.getByRole("button", { name: "Save cost" }));
    expect(await screen.findByText("Pick a category.")).toBeTruthy();
    expect(api.addCost).not.toHaveBeenCalled();
  });

  it("edits a cost and removes one only after asking, naming the cost", async () => {
    api.costs.mockResolvedValue([cost]);
    api.updateCost.mockResolvedValue(cost);
    api.removeCost.mockResolvedValue(undefined);
    open();
    await goTab("Revenue");
    fireEvent.click(await screen.findByRole("button", { name: /Edit cost Rent/ }));
    const form = screen.getByRole("form", { name: "Edit cost" });
    expect((within(form).getByLabelText("Amount in KES") as HTMLInputElement).value).toBe("1500");
    fireEvent.change(within(form).getByLabelText("Amount in KES"), { target: { value: "1800" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save changes to cost" }));
    await waitFor(() => expect(api.updateCost).toHaveBeenCalledWith("k1", expect.objectContaining({ amount: 1800 })));

    fireEvent.click(await screen.findByRole("button", { name: /Remove cost Rent/ }));
    expect(api.removeCost).not.toHaveBeenCalled();
    const ask = screen.getByRole("alertdialog");
    expect(ask.textContent).toContain("Remove the Rent cost of KES 1,500 for Dec 2026?");
    fireEvent.click(within(ask).getByRole("button", { name: "Keep cost" }));
    expect(api.removeCost).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Remove cost Rent/ }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Remove cost" }));
    await waitFor(() => expect(api.removeCost).toHaveBeenCalledWith("k1"));
  });

  it("shows no cost buttons without Costs manage", async () => {
    api.status.mockResolvedValue(status({ canManageCosts: false }));
    api.costs.mockResolvedValue([cost]);
    open();
    await goTab("Revenue");
    await screen.findByText("Rent");
    expect(screen.queryByRole("button", { name: "Add a cost" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Edit cost/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove cost/ })).toBeNull();
  });

  it("lets only a Super Admin add a category", async () => {
    open();
    await goTab("Revenue");
    expect(await screen.findByRole("button", { name: "Add a category" })).toBeTruthy();
    cleanup();
    auth.user = { staffRole: "ADMIN" };
    open();
    await goTab("Revenue");
    await screen.findByRole("button", { name: "Add a cost" });
    expect(screen.queryByRole("button", { name: "Add a category" })).toBeNull();
  });
});

describe("review fixes", () => {
  it("shows the store's message when a save is refused and keeps what was typed", async () => {
    const { ApiError } = await import("@/services/adminApi");
    api.addCost.mockRejectedValueOnce(new ApiError({ status: 400, message: "Amount has too many decimals" }));
    open();
    await goTab("Revenue");
    fireEvent.click(await screen.findByRole("button", { name: "Add a cost" }));
    const form = screen.getByRole("form", { name: "Add a cost" });
    fireEvent.change(within(form).getByLabelText("Category"), { target: { value: "c1" } });
    fireEvent.change(within(form).getByLabelText("Amount in KES"), { target: { value: "10.555" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save cost" }));
    expect(await within(form).findByText(/too many decimals/)).toBeTruthy();
    expect((within(form).getByLabelText("Amount in KES") as HTMLInputElement).value).toBe("10.555");
  });

  it("shows Product removed instead of a button when a product id is missing", async () => {
    api.revenue.mockResolvedValue({ months: [month("2026-12", { costOfGoodsComplete: false, missingCostProducts: [{ productId: null, name: "Gone", units: 1 }] })], total: { revenue: 0, costOfGoods: 0, costs: 0, left: 0 } });
    api.products.mockResolvedValue({ items: [{ kind: "PRODUCT", id: null, name: "Old box", units: 1, orders: 1, value: 100 }] });
    open();
    await goTab("Revenue");
    const box = await screen.findByTestId("missing-cost");
    expect(within(box).queryByRole("link")).toBeNull();
    expect(within(box).getByText("Product removed")).toBeTruthy();
    await goTab("Products");
    const row = await screen.findByTestId("product-row");
    expect(within(row).queryByRole("link")).toBeNull();
    expect(row.textContent).toContain("Product removed");
  });

  it("shows Made to order and keeps those out of the Low and Out filters", async () => {
    api.stock.mockResolvedValue({ inStock: 0, low: 0, out: 0, items: [{ productId: "m", name: "Custom box", stockCount: 0, stockStatus: "MADE_TO_ORDER", lowStockThreshold: 5, unitsSold30d: 3, perWeek: 0.7, weeksLeft: null }] });
    open();
    await goTab("Stock");
    expect(await screen.findByText("Made to order")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Out of stock" }));
    expect(screen.queryByText("Custom box")).toBeNull();
  });

  it("shows the Settings switch only to Super Admins, card and table row alike", async () => {
    const rows = [{ key: "analytics.sales.enabled", value: "false" }, { key: "shop.name", value: "Moments" }];
    vi.spyOn(adminResources.settings, "list").mockResolvedValue(rows);
    const { default: Settings } = await import("./_adminAuth.admin.settings");
    auth.user = { staffRole: "ADMIN" };
    (auth as Record<string, unknown>).isAdmin = true;
    render(<MemoryRouter><Settings /></MemoryRouter>);
    expect(await screen.findByText("shop.name")).toBeTruthy();
    expect(screen.queryByText("analytics.sales.enabled")).toBeNull();
    cleanup();
    auth.user = { staffRole: "SUPER_ADMIN" };
    render(<MemoryRouter><Settings /></MemoryRouter>);
    expect(await screen.findByText("analytics.sales.enabled")).toBeTruthy();
    delete (auth as Record<string, unknown>).isAdmin;
  });
});

describe("Settings switch", () => {
  it("switches the setting on and off", async () => {
    const list = vi.spyOn(adminResources.settings, "list").mockResolvedValue([{ key: "analytics.sales.enabled", value: "false" }]);
    const upsert = vi.spyOn(adminResources.settings, "upsert").mockResolvedValue({ key: "analytics.sales.enabled", value: "true" });
    render(<SalesSwitchCard />);
    expect(await screen.findByText("Sales and revenue page is off")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Switch on Sales and revenue" }));
    await waitFor(() => expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ key: "analytics.sales.enabled", value: "true" })));
    expect(await screen.findByText("Sales and revenue page is on")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Switch off Sales and revenue" })).toBeTruthy();
    list.mockRestore(); upsert.mockRestore();
  });
});
