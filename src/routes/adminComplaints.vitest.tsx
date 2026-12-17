import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/layouts/AdminLayout", () => ({ AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ user: null, hasPermission: (p: string) => p === "ORDER_PREPARE" }) }));
vi.mock("@/lib/roles", () => ({ resolveStaffRole: () => "STAFF" }));
vi.mock("@/lib/adminErrorToast", () => ({ reportAdminError: vi.fn() }));

const list = vi.fn();
const update = vi.fn();
vi.mock("@/services/adminResources", () => ({
  adminResources: { complaints: { list: (...a: unknown[]) => list(...a), update: (...a: unknown[]) => update(...a) } },
}));

import AdminComplaintsPage from "@/routes/_adminAuth.admin.complaints";

const row = {
  id: "c1", orderReference: "ORD-9", customerName: "Wanjiru", customerEmail: "w@x.co", contactPhone: "0711", reason: "WRONG_ITEM",
  details: "Got blue boxes, ordered white", status: "OPEN", staffNote: null, createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", resolvedAt: null,
};

afterEach(() => { cleanup(); list.mockReset(); update.mockReset(); });

describe("staff complaints page", () => {
  it("lists complaints and sends the status update", async () => {
    list.mockResolvedValue([row]);
    update.mockResolvedValueOnce({ ...row, status: "IN_PROGRESS" }).mockResolvedValueOnce({ ...row, status: "RESOLVED", staffNote: "Swapped" });
    render(<MemoryRouter><AdminComplaintsPage /></MemoryRouter>);
    await screen.findByText("ORD-9");
    expect(screen.getByText("Wrong item")).toBeTruthy();
    expect(screen.getByText("Got blue boxes, ordered white")).toBeTruthy();
    expect(list).toHaveBeenCalledWith("OPEN");

    fireEvent.click(screen.getByText("Start looking at it"));
    await waitFor(() => expect(update).toHaveBeenCalledWith("c1", { status: "IN_PROGRESS", staffNote: undefined }));

    fireEvent.click(screen.getByText("Mark resolved"));
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Swapped" } });
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(update).toHaveBeenCalledWith("c1", { status: "RESOLVED", staffNote: "Swapped" }));
    await screen.findAllByText("Resolved");
  });
});
