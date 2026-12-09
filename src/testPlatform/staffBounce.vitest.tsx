import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StaffLinkGate, redirectToStaffSignIn } from "@/components/StaffLinkGate";
import { TestPlatformGate } from "./TestPlatformGate";
import { TEST_PASS_KEY } from "@/lib/testPlatform";
import { BOUNCE_WINDOW_MS, STAFF_BOUNCE_KEY, allowStaffBounce, clearStaffBounces } from "@/lib/staffBounce";

const replace = vi.fn();

function at(hostname: string, path: string) {
  const u = new URL(path, `https://${hostname}`);
  window.history.replaceState(null, "", u.pathname + u.search);
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      pathname: u.pathname,
      search: u.search,
      hash: "",
      href: u.href,
      hostname,
      origin: u.origin,
      protocol: "https:",
      host: hostname,
      replace,
      assign: vi.fn(),
      reload: vi.fn(),
    },
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  replace.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("bounce guard on a test host", () => {
  it("allows 2 trips within 2 minutes, stops the third, and allows again once the window has passed", () => {
    at("staff-test.momentspackaging.com", "/admin");
    const t = 1_000_000;
    expect(allowStaffBounce(t)).toBe(true);
    expect(allowStaffBounce(t + 1000)).toBe(true);
    expect(allowStaffBounce(t + 2000)).toBe(false);
    expect(allowStaffBounce(t + 1000 + BOUNCE_WINDOW_MS)).toBe(true);
    clearStaffBounces();
    expect(window.sessionStorage.getItem(STAFF_BOUNCE_KEY)).toBeNull();
  });

  it("the staff sign-in redirect stops after the limit with a message; Try again clears the count and goes", async () => {
    at("staff-test.momentspackaging.com", "/admin/login");
    expect(redirectToStaffSignIn("/admin")).toBe(true);
    expect(redirectToStaffSignIn("/admin")).toBe(true);
    expect(replace).toHaveBeenCalledTimes(2);
    replace.mockReset();

    render(<StaffLinkGate wantedPath="/admin/orders" />);
    expect(await screen.findByText("Sign-in to the test platform keeps failing")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Switch app" }).getAttribute("href")).toBe(
      "https://staff.momentspackaging.com/",
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(replace).toHaveBeenCalledWith(
      "https://staff.momentspackaging.com/?go=test-shop-admin&path=%2Fadmin%2Forders",
    );
    expect(JSON.parse(window.sessionStorage.getItem(STAFF_BOUNCE_KEY) ?? "[]")).toHaveLength(1);
    expect(screen.queryByText("Sign-in to the test platform keeps failing")).toBeNull();
  });

  it("shop-test with no pass: stops after the limit instead of another trip", async () => {
    at("shop-test.momentspackaging.com", "/deals");
    allowStaffBounce();
    allowStaffBounce();
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    expect(await screen.findByText("Sign-in to the test platform keeps failing")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("https://staff.momentspackaging.com/?go=test-shop&path=%2Fdeals"),
    );
  });

  it("a pass the store accepts resets the count", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 200 })));
    window.localStorage.setItem(
      TEST_PASS_KEY,
      JSON.stringify({ pass: "P1", expiresAt: new Date(Date.now() + 3600_000).toISOString() }),
    );
    at("shop-test.momentspackaging.com", "/deals");
    allowStaffBounce();
    allowStaffBounce();
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    expect(await screen.findByText("THE APP")).toBeTruthy();
    expect(window.sessionStorage.getItem(STAFF_BOUNCE_KEY)).toBeNull();
  });
});

describe("live hosts never use the guard", () => {
  it.each(["staff.momentspackaging.com", "momentspackaging.com"])("%s: every redirect goes, nothing stored", (host) => {
    at(host, "/admin/login");
    for (let i = 0; i < 6; i += 1) expect(redirectToStaffSignIn("/admin")).toBe(true);
    expect(replace).toHaveBeenCalledTimes(6);
    expect(window.sessionStorage.getItem(STAFF_BOUNCE_KEY)).toBeNull();
    render(<StaffLinkGate wantedPath="/admin" />);
    expect(screen.queryByText("Sign-in to the test platform keeps failing")).toBeNull();
    expect(replace).toHaveBeenCalledTimes(7);
  });
});
