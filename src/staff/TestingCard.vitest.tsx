import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/components/TurnstileWidget", () => ({ TurnstileWidget: () => null }));
vi.mock("./staffApi", async (orig) => {
  const real = await orig<typeof import("./staffApi")>();
  return {
    ...real,
    checkCrmAccess: vi.fn(async () => true),
    handoffWithRefresh: vi.fn(async () => "CODE123"),
  };
});

import StaffApp from "./StaffApp";
import * as api from "./staffApi";

const assign = vi.fn();

function signIn(staff: { permissions?: string[]; staffRoleName?: string }, roles?: string[]) {
  window.localStorage.setItem(
    api.STAFF_SESSION_KEY,
    JSON.stringify({ accessToken: "a.b.c", user: { email: "x@y.z", roles }, staff }),
  );
  window.history.pushState({}, "", "/choose");
  // jsdom cannot navigate: swap in a copy of the location whose assign() is a spy.
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      pathname: "/choose",
      search: "",
      hash: "",
      href: "http://localhost:3000/choose",
      hostname: "localhost",
      origin: "http://localhost:3000",
      protocol: "http:",
      host: "localhost:3000",
      assign,
    },
  });
}

beforeEach(() => {
  window.localStorage.clear();
  assign.mockReset();
  vi.mocked(api.handoffWithRefresh).mockClear();
});
afterEach(cleanup);

describe("Testing card", () => {
  it("is hidden without permission", async () => {
    signIn({ permissions: ["PERM_ORDERS_VIEW"], staffRoleName: "SALES" });
    render(<StaffApp />);
    await screen.findByText("Where to?");
    expect(screen.queryByText("Testing")).toBeNull();
  });

  it("is shown for SUPER_ADMIN", async () => {
    signIn({ permissions: [], staffRoleName: "SUPER_ADMIN" });
    render(<StaffApp />);
    expect(await screen.findByText("Testing")).toBeTruthy();
  });

  it("is shown for PERM_TEST_PLATFORM", async () => {
    signIn({ permissions: ["PERM_TEST_PLATFORM"], staffRoleName: "SALES" });
    render(<StaffApp />);
    expect(await screen.findByText("Testing")).toBeTruthy();
  });

  it("opens the test CRM with the TEST_CRM target and test origin", async () => {
    signIn({ permissions: ["PERM_TEST_PLATFORM"] });
    render(<StaffApp />);
    fireEvent.click(await screen.findByText("Testing"));
    fireEvent.click(screen.getByRole("button", { name: "Open the test CRM" }));
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(api.handoffWithRefresh).toHaveBeenCalledWith(expect.anything(), "TEST_CRM");
    expect(assign).toHaveBeenCalledWith(
      "https://crm-test.momentspackaging.com/auth/callback#code=CODE123",
    );
  });

  it("Talk to Mimi is a plain link and the test shop admin is disabled", async () => {
    signIn({ permissions: ["PERM_TEST_PLATFORM"] });
    render(<StaffApp />);
    fireEvent.click(await screen.findByText("Testing"));
    const mimi = screen.getByRole("link", { name: "Talk to Mimi" });
    expect(mimi.getAttribute("href")).toBe("https://test-phone.momentspackaging.com/");
    const shop = screen.getByRole("button", { name: /Open the test shop admin/ });
    expect((shop as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/made-up data, nothing here touches real customers/)).toBeTruthy();
  });
});
