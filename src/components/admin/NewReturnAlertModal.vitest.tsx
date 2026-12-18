import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const note = (id: string, type: string) => ({ id, type, title: "t", message: "m", read: false, createdAt: "", orderReference: "ORD-1" });
let alerts: ReturnType<typeof note>[] = [];
const acknowledgeReturns = vi.fn();
const markRead = vi.fn().mockResolvedValue(undefined);
let perms: string[] = [];
vi.mock("@/contexts/AdminReturnAlertsContext", () => ({ useAdminReturnAlerts: () => ({ returnAlerts: alerts, acknowledgeReturns }) }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ user: null, hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock("@/lib/roles", () => ({ resolveStaffRole: () => "STAFF" }));
vi.mock("@/services/adminResources", () => ({ adminResources: { notifications: { markRead: (...a: unknown[]) => markRead(...a) } } }));
const flash = vi.fn((_t: string) => () => {});
vi.mock("@/lib/titleFlash", () => ({ startTitleFlash: (t: string) => flash(t) }));
vi.mock("@/lib/orderAlertSound", () => ({ startOrderAlertSound: vi.fn(), stopOrderAlertSound: vi.fn() }));

import { NewReturnAlertModal } from "@/components/admin/NewReturnAlertModal";
const show = () => render(<MemoryRouter><NewReturnAlertModal /></MemoryRouter>);
afterEach(() => { flash.mockClear(); cleanup(); markRead.mockClear(); acknowledgeReturns.mockClear(); });

describe("NewReturnAlertModal", () => {
  it("title flash says NEW REPLY! for replies and NEW RETURN! otherwise", () => {
    alerts = [note("r", "CUSTOMER_REPLY")]; perms = [];
    show();
    expect(flash).toHaveBeenCalledWith("(1) NEW REPLY!");
    cleanup(); flash.mockClear();
    alerts = [note("r", "CUSTOMER_REPLY"), note("c", "ORDER_COMPLAINT")];
    show();
    expect(flash).toHaveBeenCalledWith("(2) NEW RETURN!");
  });

  it("staff without permission only see Acknowledge, which marks nothing read", () => {
    alerts = [note("a", "REFUND_REQUESTED")]; perms = [];
    show();
    expect(screen.queryByText("Open return requests")).toBeNull();
    expect(screen.getByText("Please tell a manager who handles returns.")).toBeTruthy();
    fireEvent.click(screen.getByText("Acknowledge"));
    expect(markRead).not.toHaveBeenCalled();
    expect(acknowledgeReturns).toHaveBeenCalled();
  });

  it("all returns: Open return requests marks them read", () => {
    alerts = [note("a", "REFUND_REQUESTED")]; perms = ["PAYMENT_REFUND"];
    show();
    expect(screen.queryByText("Open complaints")).toBeNull();
    fireEvent.click(screen.getByText("Open return requests"));
    expect(markRead).toHaveBeenCalledWith("a");
  });

  it("all complaints: Open complaints only", () => {
    alerts = [note("c", "ORDER_COMPLAINT")]; perms = ["ORDER_VIEW"];
    show();
    expect(screen.queryByText("Open return requests")).toBeNull();
    fireEvent.click(screen.getByText("Open complaints"));
    expect(markRead).toHaveBeenCalledWith("c");
  });

  it("mixed: both buttons, each marks only its own kind", () => {
    alerts = [note("a", "REFUND_REQUESTED"), note("c", "ORDER_COMPLAINT")]; perms = ["PAYMENT_REFUND", "ORDER_VIEW"];
    show();
    fireEvent.click(screen.getByText("Open complaints"));
    expect(markRead).toHaveBeenCalledTimes(1);
    expect(markRead).toHaveBeenCalledWith("c");
    expect(screen.getByText("Open return requests")).toBeTruthy();
  });
});
