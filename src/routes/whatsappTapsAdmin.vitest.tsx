import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const adminJson = vi.hoisted(() => vi.fn());
const adminFetch = vi.hoisted(() => vi.fn());
const perm = vi.hoisted(() => ({ allowed: true }));
vi.mock("@/services/adminApi", () => ({ adminJson, adminFetch }));
vi.mock("@/lib/useRequirePermission", () => ({ useRequirePermission: () => perm.allowed }));
vi.mock("@/lib/adminErrorToast", () => ({ reportAdminError: vi.fn() }));
vi.mock("@/layouts/AdminLayout", () => ({ AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

import TapsPage from "./_adminAuth.admin.whatsapp-taps";
import { OrderSourceFields } from "@/components/admin/OrderSourceFields";

const TAP = {
  id: "t1", code: "AB23CD", clickedAt: "2026-12-26T09:00:00Z", channel: "GOOGLE_ADS", campaign: "search_nairobi", path: "/cart", source: "CART",
  items: [{ type: "PRODUCT", name: "Kraft tub", pack: "Carton of 300", quantity: 2, lineTotalKes: 5400 }],
  valueKes: 5400, valueComplete: false, outcome: null, outcomeAt: null, outcomeBy: null, orderId: "o1", orderReference: "MPK-1",
};

beforeEach(() => {
  perm.allowed = true;
  adminJson.mockReset();
  adminFetch.mockReset();
  adminJson.mockResolvedValue({ total: 1, page: 0, size: 50, taps: [TAP] });
});
afterEach(cleanup);

const open = () => render(<MemoryRouter><TapsPage /></MemoryRouter>);
const table = async () => {
  const t = screen.getByRole("table");
  await within(t).findByText("AB23CD");
  return within(t);
};

describe("WhatsApp taps page", () => {
  it("lists the last 7 days in plain words", async () => {
    open();
    const t = await table();
    expect(t.getByText("Google ad")).toBeTruthy();
    expect(t.getByText("2 x Kraft tub, Carton of 300: KSh 5,400")).toBeTruthy();
    expect(t.getByText("part of the price is not known")).toBeTruthy();
    expect(t.getByRole("link", { name: "MPK-1" }).getAttribute("href")).toBe("/admin/orders/o1");
    const url = new URL(adminJson.mock.calls[0][0], "http://x");
    expect(url.searchParams.get("from")).toMatch(/T21:00:00\.000Z$/);
    expect(Date.parse(url.searchParams.get("to")!) - Date.parse(url.searchParams.get("from")!)).toBe(7 * 86400000);
  });

  it("filters by mark", async () => {
    open();
    await table();
    fireEvent.change(screen.getByLabelText("Mark"), { target: { value: "SOLD" } });
    await waitFor(() => expect(adminJson.mock.lastCall![0]).toContain("outcome=SOLD"));
  });

  it("saves a mark and clears it", async () => {
    open();
    const t = await table();
    adminJson.mockResolvedValueOnce({ ...TAP, outcome: "SOLD", outcomeBy: "Ann" });
    fireEvent.click(t.getByRole("button", { name: "Sold" }));
    await t.findByText(/Marked by Ann/);
    expect(adminJson).toHaveBeenLastCalledWith("/api/v1/admin/marketing/contact-taps/t1/outcome", { method: "PUT", body: '{"outcome":"SOLD"}' });
    adminJson.mockResolvedValueOnce(TAP);
    fireEvent.click(t.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(t.queryByRole("button", { name: "Clear" })).toBeNull());
    expect(adminJson.mock.lastCall![1].body).toBe('{"outcome":null}');
  });

  it("undoes the mark and says so when saving fails", async () => {
    open();
    const t = await table();
    adminJson.mockRejectedValueOnce(new Error("500"));
    fireEvent.click(t.getByRole("button", { name: "Not sold" }));
    expect((await t.findByRole("alert")).textContent).toContain("not saved");
    expect(t.getByRole("button", { name: "Not sold" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("shows and asks for nothing without the permission", () => {
    perm.allowed = false;
    open();
    expect(screen.queryByRole("table")).toBeNull();
    expect(adminJson).not.toHaveBeenCalled();
  });
});

describe("code lookup on an order", () => {
  const show = async (answer: object) => {
    adminFetch.mockResolvedValue({ ok: true, json: async () => answer });
    render(<OrderSourceFields contactVia="" onContactVia={() => {}} code="AB23CD" onCode={() => {}} />);
    await screen.findByText(/Source found: GOOGLE_ADS, campaign cups/);
  };
  const OLD = { found: true, channel: "GOOGLE_ADS", campaign: "cups", clickedAt: null };

  it("shows page, items, value and the order that has the code", async () => {
    await show({ ...OLD, path: "/cart", items: TAP.items, valueKes: 5400, valueComplete: false, orderReference: "MPK-1" });
    const box = screen.getByTestId("code-details");
    expect(box.textContent).toContain("Page: /cart");
    expect(box.textContent).toContain("2 x Kraft tub, Carton of 300");
    expect(box.textContent).toContain("KSh 5,400 (part of the price is not known)");
    expect(box.textContent).toContain("Already used on order MPK-1");
  });

  it("still works with the old answer", async () => {
    await show(OLD);
    expect(screen.getByTestId("code-details").textContent).toBe("");
  });
});
