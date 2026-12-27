import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const api = vi.hoisted(() => ({ settings: vi.fn(), saveSettings: vi.fn(), refreshLockers: vi.fn(), testPage: vi.fn(), lockers: vi.fn() }));
vi.mock("@/services/chuiApi", () => ({ chuiApi: api }));
vi.mock("@/layouts/AdminLayout", () => ({ AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: {} }) }));
vi.mock("@/lib/adminErrorToast", () => ({ reportAdminError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const orders = [
  { id: "1", reference: "ORD-LOCKER", status: "READY_FOR_DISPATCH", paymentStatus: "PAID", fulfillmentType: "CHUI_LOCKER", items: [] },
  { id: "2", reference: "ORD-COURIER", status: "READY_FOR_DISPATCH", paymentStatus: "PAID", fulfillmentType: "MANUAL_DELIVERY", items: [] },
];
vi.mock("@/contexts/AdminOrdersContext", () => ({ useAdminOrders: () => ({ orders, initialLoading: false, refresh: vi.fn() }) }));
vi.mock("@/lib/useRequirePermission", () => ({ useRequirePermission: () => true }));
vi.mock("@/components/admin/DispatchChecklist", () => ({ DispatchChecklist: () => null }));
vi.mock("@/components/admin/QueueFreshness", () => ({ QueueFreshness: () => null }));
vi.mock("@/components/admin/AssignSelect", () => ({ AssignSelect: () => null }));
vi.mock("@/components/admin/HelpPanel", () => ({ HelpPanel: () => null, HelpAnchor: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));

import LockerSettings from "@/routes/_adminAuth.admin.chui-lockers";
import TestPage from "@/routes/_adminAuth.admin.chui-test";
import DispatchQueue from "@/routes/_adminAuth.admin.queues.dispatch";

const settings = {
  enabled: false, feeKes: 250, offered: false, system: "PRETEND", openLockers: 3, lockersUpdatedAt: null, lockerListProblem: null,
};
const show = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>);

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("parcel locker admin pages", () => {
  it("saves the switch and an empty fee as null", async () => {
    api.settings.mockResolvedValue(settings);
    api.saveSettings.mockResolvedValue(settings);
    show(<LockerSettings />);
    screen.getByText("Customers cannot choose a parcel locker yet. The checkout step is still to be built.");
    fireEvent.click(await screen.findByRole("switch"));
    fireEvent.change(screen.getByLabelText("Fee (KES)"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.saveSettings).toHaveBeenCalledWith(true, null));
  });

  it("copes with settings that have nothing set", async () => {
    api.settings.mockResolvedValue({ enabled: false, offered: false, system: "PRETEND", openLockers: 0 });
    show(<LockerSettings />);
    expect(((await screen.findByLabelText("Fee (KES)")) as HTMLInputElement).value).toBe("");
    screen.getByText("Never");
  });

  it("the test page says it is not available where the server says so", async () => {
    api.testPage.mockResolvedValue({ available: false, parcels: [] });
    show(<TestPage />);
    await screen.findByText("This page is not available here.");
    expect(screen.queryByText("1. Make a test order")).toBeNull();
    expect(api.lockers).not.toHaveBeenCalled();
  });

  it("the dispatch queue leaves locker orders out", () => {
    show(<DispatchQueue />);
    expect(screen.getAllByText("ORD-COURIER").length).toBeGreaterThan(0);
    expect(screen.queryByText("ORD-LOCKER")).toBeNull();
  });
});
