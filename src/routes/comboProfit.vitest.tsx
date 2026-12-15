import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.setConfig({ testTimeout: 30000 });
vi.mock("@/layouts/AdminLayout", () => ({
  AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
const auth = vi.hoisted(() => ({ staffRole: "SUPER_ADMIN" as string }));
vi.mock("@/contexts/AdminAuthContext", () => ({
  useAuth: () => ({
    isAdmin: true,
    user: { staffRole: auth.staffRole, isStaff: true, role: "ADMIN" },
    hasPermission: () => true,
  }),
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
    return res.status === 204 ? undefined : res.json();
  };
  return { ...actual, adminJson: call, adminFetch: fetch };
});

import ProfitPage from "./_adminAuth.admin.combos.profit";
import { ComboProfitAlertsBanner } from "@/components/admin/ComboProfitAlertsBanner";

const line = (n: string) => ({
  productId: n,
  productName: n,
  packQuantity: 1,
  packName: null,
  quantity: 1,
  unitPrice: 100,
  sellingTotal: 100,
  discount: 5,
  pricePaid: 95,
  cost: 70,
  marginKsh: 25,
  marginPercent: 26.3,
  light: "GREEN",
  costMissing: false,
  noDiscountReason: null,
});
function combo(over: Record<string, unknown> = {}) {
  return {
    comboId: "c1",
    name: "Cafe pack",
    slug: "cafe",
    status: "ON",
    mode: "FIXED",
    familyName: "Cafe",
    version: 3,
    percentOff: 5,
    worstPercent: 5,
    discountEditable: true,
    januaryCouponsValue: null,
    cost: 11000,
    sellingTotal: 14700,
    discountableTotal: 14700,
    discount: 735,
    pricePaid: 13965,
    marginKsh: 2965,
    marginPercent: 21.23,
    light: "GREEN",
    costMissing: false,
    missingCostProducts: [],
    maxPercentForFloor: 9.5,
    hidden: {
      deliveryCost: 300,
      paymentFee: 200,
      coupons: 0,
      marginKsh: 2465,
      marginPercent: 17.65,
      light: "AMBER",
    },
    lines: [line("Pan"), line("Tray")],
    ...over,
  };
}
function overview(
  combos = [
    combo(),
    combo({
      comboId: "c2",
      name: "Bar pack",
      marginPercent: 8,
      marginKsh: 800,
      light: "RED",
      mode: "OPEN",
      discountEditable: false,
    }),
    combo({
      comboId: "c3",
      name: "Mystery",
      cost: null,
      marginPercent: null,
      marginKsh: null,
      light: "NONE",
      costMissing: true,
      missingCostProducts: ["Glass"],
    }),
  ],
  over: Record<string, unknown> = {},
) {
  return {
    settings: {
      floorPercent: 10,
      cbdDeliveryCost: 300,
      paymentFeePercent: 1.5,
      freeDeliveryFrom: 5000,
      largestPercent: 12,
    },
    openAlerts: 0,
    combos,
    ...over,
  };
}

type Handler = (url: string, init?: RequestInit) => { status?: number; body?: unknown } | undefined;
const calls: { url: string; method: string; body: unknown }[] = [];
function mockFetch(extra: Handler = () => undefined, ov = overview()) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const r = extra(url, init);
      if (r) return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 });
      if (url.endsWith("/combo-profit/combos")) return new Response(JSON.stringify(ov));
      if (url.includes("/alerts")) return new Response("[]");
      if (url.includes("/changes")) return new Response("[]");
      if (url.endsWith("/online-markup"))
        return new Response(
          JSON.stringify({ markupPercent: 0, markupOn: false, updatedAt: null, updatedBy: null }),
        );
      return new Response("{}");
    }),
  );
}
const renderPage = () =>
  render(
    <MemoryRouter>
      <ProfitPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  calls.length = 0;
  auth.staffRole = "SUPER_ADMIN";
  window.innerWidth = 1200;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Combo profit page", () => {
  it("shows rows sorted by margin, cost missing badge, and expands lines", async () => {
    mockFetch();
    renderPage();
    await screen.findByText("Bar pack");
    const rows = screen.getAllByTestId(/^combo-row-/).map((r) => r.getAttribute("data-testid"));
    expect(rows).toEqual(["combo-row-c2", "combo-row-c1", "combo-row-c3"]);
    expect(screen.getByText(/Cost missing: Glass/)).toBeTruthy();
    expect(screen.getByText("Edit in the combo editor")).toBeTruthy();
    expect(screen.queryByTestId("line-c1-0")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cafe pack" }));
    expect(screen.getByTestId("line-c1-0")).toBeTruthy();
    expect(screen.getByTestId("line-c1-1")).toBeTruthy();
  });

  it("swaps margins after hidden costs", async () => {
    mockFetch();
    renderPage();
    await screen.findByText("Cafe pack");
    const row = () => within(screen.getByTestId("combo-row-c1"));
    expect(row().getByText("21.2%")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "After hidden costs" }));
    expect(row().getByText("17.7%")).toBeTruthy();
  });

  it("shows the hint when there is no floor", async () => {
    const ov = overview();
    ov.settings.floorPercent = null as never;
    mockFetch(() => undefined, ov);
    renderPage();
    await screen.findByText(/No lowest profit set yet/);
  });

  it("names a combo that loses money and explains the columns in plain words", async () => {
    mockFetch(
      () => undefined,
      overview([
        combo({
          comboId: "c9",
          name: "Loss pack",
          marginKsh: -251,
          marginPercent: -1.4,
          light: "RED",
        }),
      ]),
    );
    renderPage();
    await screen.findAllByText("Loss pack");
    expect(screen.getAllByText("Losing money").length).toBeGreaterThan(0);
    expect(screen.getByText("How to read this page")).toBeTruthy();
    expect(screen.getAllByText("Moments gets").length).toBeGreaterThan(0);
  });

  it("lists alerts with a Seen button", async () => {
    const alert = {
      id: "a1",
      comboId: "c1",
      comboName: "Cafe pack",
      raisedAt: "2026-12-01",
      floorPercent: 10,
      marginBeforePercent: 12,
      marginAfterPercent: 8,
      percentBefore: 5,
      percentAfter: 5,
      stillUnder: true,
    };
    mockFetch(
      (url, init) =>
        url.endsWith("/alerts") && !init?.method
          ? { body: [alert] }
          : url.endsWith("/alerts/a1/seen")
            ? { status: 204, body: undefined }
            : undefined,
      overview(undefined, { openAlerts: 1 }) as never,
    );
    renderPage();
    const btn = await screen.findByRole("button", { name: "Seen" });
    fireEvent.click(btn);
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith("/alerts/a1/seen") && c.method === "POST")).toBe(
        true,
      ),
    );
  });
});

describe("Discount dialog", () => {
  async function openDialog() {
    renderPage();
    await screen.findByText("Cafe pack");
    const btns = screen.getAllByRole("button", { name: "Edit discount" });
    fireEvent.click(btns[0]);
    await screen.findByLabelText("% of price");
  }
  const val = (l: string) => (screen.getByLabelText(l) as HTMLInputElement).value;

  it("refuses a saving bigger than half of what we earn", async () => {
    mockFetch(
      () => undefined,
      overview([
        combo({
          percentOff: 1,
          worstPercent: 1,
          cost: 14000,
          sellingTotal: 14700,
          discountableTotal: 14700,
          maxPercentForFloor: null,
        }),
      ]),
    );
    await openDialog();
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "5" } });
    expect(screen.getByText(/at most half of what we earn on this combo \(KSh 350\)/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "2" } });
    expect(screen.queryByText(/at most half of what we earn/)).toBeNull();
  });

  it("judges a combo with steps by its biggest step, as the store does", async () => {
    mockFetch(
      () => undefined,
      overview([
        combo({
          mode: "FLEXIBLE",
          percentOff: 1,
          worstPercent: 4,
          cost: 14000,
          sellingTotal: 14700,
          discountableTotal: 14700,
          maxPercentForFloor: null,
        }),
      ]),
    );
    await openDialog();
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "2" } });
    expect(screen.getByText(/biggest step already gives 4%/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "0.5" } });
    expect(screen.queryByText(/biggest step/)).toBeNull();
  });

  it("keeps the three inputs in step and blocks above the floor limit", async () => {
    mockFetch();
    await openDialog();
    expect(val("KSh")).toBe("735");
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "8" } });
    expect(val("KSh")).toBe("1176");
    expect(val("% of what we earn")).toBe("31.78");
    fireEvent.change(screen.getByLabelText("KSh"), { target: { value: "1470" } });
    expect(val("% of price")).toBe("10");
    fireEvent.change(screen.getByLabelText("% of what we earn"), { target: { value: "20" } });
    expect(val("KSh")).toBe("740");
    expect(screen.getByText("Most allowed: 9.5%")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "10" } });
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Most allowed: 9.5%/, { selector: "p" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "9" } });
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("previews then saves with expectedVersion", async () => {
    const f = (b: number, d: number, m: number) => ({
      percentOff: b,
      discount: d,
      pricePaid: 14700 - d,
      marginKsh: 1,
      marginPercent: m,
    });
    mockFetch((url, init) => {
      if (url.endsWith("/discount/preview"))
        return {
          body: {
            before: f(5, 735, 21.23),
            after: f(8, 1176, 18.4),
            floorPercent: 10,
            allowed: true,
            reason: null,
            maxPercentForFloor: 9.5,
          },
        };
      if (url.endsWith("/discount") && init?.method === "PUT")
        return { body: combo({ percentOff: 8, version: 4 }) };
      return undefined;
    });
    await openDialog();
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText(
      "Change discount from 5% (KSh 735) to 8% (KSh 1,176)? Margin left goes from 21.2% to 18.4%.",
    );
    expect(calls.some((c) => c.method === "PUT")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PUT")).toBe(true));
    const put = calls.find((c) => c.method === "PUT")!;
    expect(put.url).toContain("/combos/c1/discount");
    expect(put.body).toEqual({ percentOff: 8, expectedVersion: 3 });
    const order = calls
      .filter((c) => c.method !== "GET")
      .map((c) => c.method + c.url.split("/").pop());
    expect(order).toEqual(["POSTpreview", "PUTdiscount"]);
  });

  it("tells the user on a 409", async () => {
    const f = { percentOff: 5, discount: 735, pricePaid: 1, marginKsh: 1, marginPercent: 20 };
    mockFetch((url, init) => {
      if (url.endsWith("/discount/preview"))
        return {
          body: {
            before: f,
            after: { ...f, percentOff: 8 },
            floorPercent: 10,
            allowed: true,
            reason: null,
            maxPercentForFloor: 9.5,
          },
        };
      if (init?.method === "PUT") return { status: 409, body: { message: "version" } };
      return undefined;
    });
    await openDialog();
    fireEvent.change(screen.getByLabelText("% of price"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await screen.findByText(/Someone else changed this combo/);
    // the figures here are old now: saving again from this window could undo the other person's change
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("Online markup section", () => {
  it("is hidden for staff who are not Super Admin", async () => {
    auth.staffRole = "ADMIN";
    mockFetch();
    renderPage();
    await screen.findByText("Cafe pack");
    expect(screen.queryByText("Online markup")).toBeNull();
    expect(calls.some((c) => c.url.includes("online-markup"))).toBe(false);
  });

  it("previews then applies after a plain warning", async () => {
    mockFetch((url, init) => {
      if (url.endsWith("/online-markup/preview"))
        return {
          body: {
            productsChecked: 100,
            productsChanging: 40,
            adminPricedSkipped: 3,
            examples: [
              { productId: "p", name: "Flour", risellerPrice: 80, priceNow: 80, priceAfter: 84 },
            ],
          },
        };
      if (url.endsWith("/online-markup") && init?.method === "PUT")
        return {
          body: { markupPercent: 5, markupOn: true, updatedAt: "2026-12-11", updatedBy: "A" },
        };
      return undefined;
    });
    renderPage();
    await screen.findByText("Online markup");
    expect(screen.getByText(/OFF/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Markup percent"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("switch", { name: "Markup on" }));
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    await screen.findByText("Flour");
    expect(screen.getByText(/3 products priced by hand are skipped/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apply this markup" }));
    await screen.findByText(/This changes live prices/);
    fireEvent.click(screen.getByRole("button", { name: "Change live prices" }));
    await waitFor(() =>
      expect(calls.some((c) => c.method === "PUT" && c.url.endsWith("/online-markup"))).toBe(true),
    );
    expect(calls.find((c) => c.method === "PUT")!.body).toEqual({
      markupPercent: 5,
      markupOn: true,
    });
  });
});

describe("ComboProfitAlertsBanner", () => {
  it("renders nothing on 403", async () => {
    mockFetch(() => ({ status: 403, body: {} }));
    const { container } = render(
      <MemoryRouter>
        <ComboProfitAlertsBanner />
      </MemoryRouter>,
    );
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(container.textContent).toBe("");
  });
  it("shows open alerts with a link", async () => {
    mockFetch(() => ({
      body: [
        {
          id: "a",
          comboId: "c",
          comboName: "Cafe pack",
          raisedAt: "x",
          floorPercent: 10,
          marginBeforePercent: 12,
          marginAfterPercent: 8,
          percentBefore: 5,
          percentAfter: 5,
          stillUnder: true,
        },
      ],
    }));
    render(
      <MemoryRouter>
        <ComboProfitAlertsBanner />
      </MemoryRouter>,
    );
    const link = await screen.findByRole("link", { name: "Open combo profit" });
    expect(link.getAttribute("href")).toBe("/admin/combos/profit");
  });
});
