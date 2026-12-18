import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("@/layouts/AdminLayout", () => ({ AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/adminErrorToast", () => ({ reportAdminError: vi.fn() }));
let perms: string[] = [];
let role = "STAFF";
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ user: null, hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock("@/lib/roles", () => ({ resolveStaffRole: () => role }));
const list = vi.fn();
vi.mock("@/services/adminResources", () => ({ adminResources: { refundRequests: { list: (...a: unknown[]) => list(...a) } } }));

import AdminRefundRequestsPage from "@/routes/_adminAuth.admin.refund-requests";

const row = {
  id: "r1", orderReference: "ORD-5", customerName: "Amina", customerEmail: "a@x.co", reason: "Crushed cups", desiredAction: "STORE_CREDIT",
  status: "PENDING", createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z",
  items: [{ id: "i1", orderItemId: "o1", name: "Cup", size: "12oz", quantityBought: 5, quantity: 2, unitPaid: 100 }],
};
afterEach(() => { cleanup(); list.mockReset(); perms = []; role = "STAFF"; });

describe("refund requests Resolve button", () => {
  it("is hidden without the refund permission", async () => {
    list.mockResolvedValue([row]);
    render(<AdminRefundRequestsPage />);
    await screen.findByText("ORD-5");
    expect(screen.queryByText("Resolve", { selector: "button" })).toBeNull();
  });
  it("shows with the refund permission", async () => {
    perms = ["PAYMENT_REFUND"];
    list.mockResolvedValue([row]);
    render(<AdminRefundRequestsPage />);
    await screen.findByText("ORD-5");
    expect(screen.getByText("Resolve", { selector: "button" })).toBeTruthy();
  });
  it("shows for a super admin", async () => {
    role = "SUPER_ADMIN";
    list.mockResolvedValue([row]);
    render(<AdminRefundRequestsPage />);
    await screen.findByText("ORD-5");
    expect(screen.getByText("Resolve", { selector: "button" })).toBeTruthy();
  });
});
