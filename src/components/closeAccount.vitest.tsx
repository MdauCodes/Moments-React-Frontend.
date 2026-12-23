import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ getDeletionStatus: vi.fn(), cancelDeletion: vi.fn(), requestDeletion: vi.fn(), confirmDeletion: vi.fn(), requestDataExport: vi.fn() }));
const closed = vi.hoisted(() => ({ list: vi.fn(), restore: vi.fn() }));
const admin = vi.hoisted(() => ({ isAdmin: true }));
vi.mock("@/services/accountPrivacyStore", () => ({ accountPrivacyStore: store }));
vi.mock("@/services/adminResources", () => ({ adminResources: { closedCustomers: closed } }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => admin }));
vi.mock("@/lib/adminErrorToast", () => ({ reportAdminError: vi.fn() }));

import { PrivacyDataSection } from "@/components/PrivacyDataSection";
import { ClosedAccountsPanel } from "@/components/admin/ClosedAccountsPanel";

const row = { id: "c1", name: "Jane W", email: "jane@example.com", phone: null, closedAt: "2026-12-23T01:00:00Z", askedByCustomer: true };

beforeEach(() => {
  admin.isAdmin = true;
  closed.list.mockResolvedValue({ rows: [row], total: 1, totalPages: 1 });
  closed.restore.mockResolvedValue({});
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("shows a customer the closing date and lets them cancel", async () => {
  store.getDeletionStatus.mockResolvedValue({ pending: true, scheduledDeletionAt: "2027-01-06T01:30:00Z", awaitingAdminApproval: false });
  store.cancelDeletion.mockResolvedValue({ message: "Account deletion cancelled" });
  render(<PrivacyDataSection />);
  expect(await screen.findByText(/Your account closes on .*January 2027/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Cancel deletion/ }));
  expect(await screen.findByRole("button", { name: "Request account deletion" })).toBeTruthy();
  expect(store.cancelDeletion).toHaveBeenCalledOnce();
});

it("still offers the request when nothing is waiting", async () => {
  store.getDeletionStatus.mockResolvedValue({ pending: false, scheduledDeletionAt: null, awaitingAdminApproval: false });
  render(<PrivacyDataSection />);
  await waitFor(() => expect(store.getDeletionStatus).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "Request account deletion" })).toBeTruthy();
});

it("lets an Admin restore a closed account", async () => {
  const onRestored = vi.fn();
  render(<ClosedAccountsPanel onRestored={onRestored} />);
  fireEvent.click(await screen.findByRole("button", { name: "Restore account" }));
  await waitFor(() => expect(onRestored).toHaveBeenCalledOnce());
  expect(closed.restore).toHaveBeenCalledWith("c1");
});

it("shows other staff the list without the restore button", async () => {
  admin.isAdmin = false;
  render(<ClosedAccountsPanel onRestored={vi.fn()} />);
  expect(await screen.findByText("Jane W")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Restore account" })).toBeNull();
});

it("says so when the list could not be loaded", async () => {
  closed.list.mockRejectedValue(new Error("down"));
  render(<ClosedAccountsPanel onRestored={vi.fn()} />);
  expect(await screen.findByText(/Could not load closed accounts/)).toBeTruthy();
});
