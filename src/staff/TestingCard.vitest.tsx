import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/components/TurnstileWidget", () => ({ TurnstileWidget: () => null }));
vi.mock("./staffApi", async (orig) => {
  const real = await orig<typeof import("./staffApi")>();
  return {
    ...real,
    checkCrmAccess: vi.fn(async () => true),
    handoffWithRefresh: vi.fn(async () => "CODE123"),
    staffLogin: vi.fn(),
    staffVerify: vi.fn(),
  };
});

import StaffApp from "./StaffApp";
import * as api from "./staffApi";

const assign = vi.fn();

function at(path: string) {
  window.history.pushState({}, "", path);
  const u = new URL(path, "http://localhost:3000");
  // jsdom cannot navigate: swap in a copy of the location whose assign() is a spy.
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      pathname: u.pathname,
      search: u.search,
      hash: "",
      href: u.href,
      hostname: "localhost",
      origin: "http://localhost:3000",
      protocol: "http:",
      host: "localhost:3000",
      assign,
    },
  });
}

function signIn(
  staff: { permissions?: string[]; staffRoleName?: string },
  roles?: string[],
  path = "/choose",
) {
  window.localStorage.setItem(
    api.STAFF_SESSION_KEY,
    JSON.stringify({ accessToken: "a.b.c", user: { email: "x@y.z", roles }, staff }),
  );
  at(path);
}

const STAFF_ANSWER = {
  kind: "STAFF" as const,
  accessToken: "a.b.c",
  user: { email: "x@y.z" },
  staff: { permissions: ["PERM_TEST_PLATFORM"] },
};

beforeEach(() => {
  window.localStorage.clear();
  assign.mockReset();
  vi.mocked(api.handoffWithRefresh).mockClear();
  vi.mocked(api.staffLogin).mockReset();
  vi.mocked(api.staffVerify).mockReset();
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

  it("lists the test pages: Mimi and the test shop are plain links", async () => {
    signIn({ permissions: ["PERM_TEST_PLATFORM"] });
    render(<StaffApp />);
    fireEvent.click(await screen.findByText("Testing"));
    const mimi = screen.getByRole("link", { name: "Talk to Mimi" });
    expect(mimi.getAttribute("href")).toBe("https://test-phone.momentspackaging.com/");
    const shop = screen.getByRole("link", { name: "Open the test shop" });
    expect(shop.getAttribute("href")).toBe("https://shop-test.momentspackaging.com");
    expect(screen.getByRole("button", { name: "Open the test shop admin" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Combos test: customer and staff side by side" }),
    ).toBeTruthy();
    expect(screen.queryByText(/Coming soon/)).toBeNull();
    expect(screen.getByText(/made-up data, nothing here touches real customers/)).toBeTruthy();
  });

  it("opens the test shop admin through the test staff callback", async () => {
    signIn({ permissions: ["PERM_TEST_PLATFORM"] });
    render(<StaffApp />);
    fireEvent.click(await screen.findByText("Testing"));
    fireEvent.click(screen.getByRole("button", { name: "Open the test shop admin" }));
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(api.handoffWithRefresh).toHaveBeenCalledWith(expect.anything(), "TEST_CRM");
    expect(assign).toHaveBeenCalledWith(
      "https://staff-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fadmin",
    );
  });

  it("opens the combos test through the test staff callback", async () => {
    signIn({ permissions: ["PERM_TEST_PLATFORM"] });
    render(<StaffApp />);
    fireEvent.click(await screen.findByText("Testing"));
    fireEvent.click(
      screen.getByRole("button", { name: "Combos test: customer and staff side by side" }),
    );
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(assign).toHaveBeenCalledWith(
      "https://staff-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fcombos-test",
    );
  });
});

describe("?go= deep link to a test page", () => {
  const cases: [string, string][] = [
    ["/?go=test-crm", "https://crm-test.momentspackaging.com/auth/callback#code=CODE123"],
    [
      "/?go=test-shop",
      "https://shop-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fdeals",
    ],
    [
      "/?go=test-shop&path=%2Fcombos%2Fparty",
      "https://shop-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fcombos%2Fparty",
    ],
    [
      "/?go=test-shop-admin&path=%2Fadmin%2Forders",
      "https://staff-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fadmin%2Forders",
    ],
    [
      "/?go=combos-test",
      "https://staff-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fcombos-test",
    ],
  ];
  for (const [path, want] of cases) {
    it(`signed in: ${path} goes straight there`, async () => {
      signIn({ permissions: ["PERM_TEST_PLATFORM"] }, undefined, path);
      render(<StaffApp />);
      await waitFor(() => expect(assign).toHaveBeenCalledWith(want));
      expect(api.handoffWithRefresh).toHaveBeenCalledTimes(1);
      expect(api.handoffWithRefresh).toHaveBeenCalledWith(expect.anything(), "TEST_CRM");
    });
  }

  // (jsdom's location is a fixed copy here, so the move to /choose itself cannot be seen: check nothing was handed over.)
  it("signed in without test permission: no hand-over (goes to the chooser)", async () => {
    signIn({ permissions: ["PERM_ORDERS_VIEW"] }, undefined, "/?go=test-shop");
    render(<StaffApp />);
    await new Promise((r) => setTimeout(r, 50));
    expect(api.handoffWithRefresh).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it("an unknown target is ignored (chooser as now)", async () => {
    signIn({ permissions: ["PERM_TEST_PLATFORM"] }, undefined, "/?go=evil");
    render(<StaffApp />);
    await new Promise((r) => setTimeout(r, 50));
    expect(api.handoffWithRefresh).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  async function typeCredentials() {
    fireEvent.change(await screen.findByLabelText(/^email/i), { target: { value: "x@y.z" } });
    fireEvent.change(document.getElementById("staff-password") as HTMLElement, { target: { value: "pw" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  }

  it("not signed in: go/path survive the sign-in", async () => {
    at("/?go=test-shop-admin&path=%2Fadmin%2Fproducts");
    vi.mocked(api.staffLogin).mockResolvedValue(STAFF_ANSWER);
    render(<StaffApp />);
    await typeCredentials();
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        "https://staff-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fadmin%2Fproducts",
      ),
    );
  });

  it("not signed in: go/path survive the email-code step", async () => {
    at("/?go=test-shop&path=%2Fcombos");
    vi.mocked(api.staffLogin).mockResolvedValue({ kind: "CODE_REQUIRED", challengeId: "ch1" });
    vi.mocked(api.staffVerify).mockResolvedValue(STAFF_ANSWER);
    render(<StaffApp />);
    await typeCredentials();
    const code = await screen.findByLabelText(/code/i);
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        "https://shop-test.momentspackaging.com/auth/test-callback#code=CODE123&next=%2Fcombos",
      ),
    );
    expect(api.staffVerify).toHaveBeenCalledWith("ch1", "123456", expect.anything());
  });
});
