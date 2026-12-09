import { describe, expect, it, vi } from "vitest";

const redirect = vi.fn();
vi.mock("@/components/StaffLinkGate", () => ({ redirectToStaffSignIn: (p: string) => redirect(p) }));

import { handleStaffUser, handleUseStaffLinkError } from "@/lib/staffSignIn";

describe("staff check on the restaurant sign-in flows", () => {
  it("sends a staff user to the staff sign-in and signs them out", async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    expect(await handleStaffUser(null, logout, true)).toBe(true);
    expect(logout).toHaveBeenCalled();
    expect(redirect).toHaveBeenCalled();
  });

  it("lets an ordinary restaurant user through", async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    expect(await handleStaffUser(null, logout, false)).toBe(false);
    expect(logout).not.toHaveBeenCalled();
  });

  it("handles the store's USE_STAFF_LINK 403 and ignores other errors", async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    expect(await handleUseStaffLinkError({ status: 403, code: "USE_STAFF_LINK" }, logout)).toBe(true);
    expect(await handleUseStaffLinkError({ status: 403, code: "OTHER" }, logout)).toBe(false);
  });
});
