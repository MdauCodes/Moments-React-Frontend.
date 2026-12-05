import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { FRESH_PASS_KEY, TestPlatformGate } from "./TestPlatformGate";
import { TEST_PASS_KEY } from "@/lib/testPlatform";
import { staffLinkFor } from "@/components/StaffLinkGate";

const replace = vi.fn();

function at(hostname: string, path: string, hash = "") {
  const u = new URL(path, `https://${hostname}`);
  window.history.replaceState(null, "", u.pathname + u.search + hash);
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      pathname: u.pathname,
      search: u.search,
      hash,
      href: u.href + hash,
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

const okJson = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const GOOD_PASS = { pass: "P1", expiresAt: new Date(Date.now() + 3600_000).toISOString() };

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  replace.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("live and local hosts", () => {
  it("live shop: just the app, no bar, no check", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    at("momentspackaging.com", "/deals");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    expect(screen.getByText("THE APP")).toBeTruthy();
    expect(screen.queryByText("Test platform")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("shop-test gate", () => {
  it("no pass: straight to the staff site deep link with this path", async () => {
    at("shop-test.momentspackaging.com", "/combos/party?x=1");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        "https://staff.momentspackaging.com/?go=test-shop&path=%2Fcombos%2Fparty%3Fx%3D1",
      ),
    );
    expect(screen.queryByText("THE APP")).toBeNull();
  });

  it("an out-of-date pass counts as none", async () => {
    window.localStorage.setItem(TEST_PASS_KEY, JSON.stringify({ pass: "P", expiresAt: "2000-01-01T00:00:00Z" }));
    at("shop-test.momentspackaging.com", "/deals");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("https://staff.momentspackaging.com/?go=test-shop&path=%2Fdeals"),
    );
  });

  it("a pass the store accepts: the site, with the Test platform bar and Switch app", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    window.localStorage.setItem(TEST_PASS_KEY, JSON.stringify(GOOD_PASS));
    at("shop-test.momentspackaging.com", "/deals");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    expect(await screen.findByText("THE APP")).toBeTruthy();
    expect(screen.getByText("Test platform")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Switch app" }).getAttribute("href")).toBe(
      "https://staff.momentspackaging.com/",
    );
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/test-pass\/check$/);
    expect(new Headers(init.headers).get("X-Test-Pass")).toBe("P1");
    expect(replace).not.toHaveBeenCalled();
  });

  it("a pass the store refuses: cleared, then the staff site deep link", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    window.localStorage.setItem(TEST_PASS_KEY, JSON.stringify(GOOD_PASS));
    at("shop-test.momentspackaging.com", "/deals");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("https://staff.momentspackaging.com/?go=test-shop&path=%2Fdeals"),
    );
    expect(window.localStorage.getItem(TEST_PASS_KEY)).toBeNull();
  });

  it("a pass the store just gave and then refuses: a plain message, no trip to the staff site", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    window.localStorage.setItem(TEST_PASS_KEY, JSON.stringify(GOOD_PASS));
    window.sessionStorage.setItem(FRESH_PASS_KEY, "1");
    at("shop-test.momentspackaging.com", "/deals");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    expect(await screen.findByText("The test shop refused the pass it just gave you")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Switch app" })[0].getAttribute("href")).toBe(
      "https://staff.momentspackaging.com/",
    );
    expect(replace).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(TEST_PASS_KEY)).toBeNull();
    expect(screen.queryByText("THE APP")).toBeNull();
  });

  it("/auth/test-callback swaps the code for a pass ({code, as: pass}) and goes to next", async () => {
    const fetchMock = vi.fn(async () => okJson({ pass: "NEW", expiresAt: "2099-01-01T00:00:00Z" }));
    vi.stubGlobal("fetch", fetchMock);
    at("shop-test.momentspackaging.com", "/auth/test-callback", "#code=C1&next=%2Fcombos");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/combos"));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/test-handoff$/);
    expect(JSON.parse(String(init.body))).toEqual({ code: "C1", as: "pass" });
    expect(JSON.parse(window.localStorage.getItem(TEST_PASS_KEY) ?? "{}").pass).toBe("NEW");
    expect(window.sessionStorage.getItem(FRESH_PASS_KEY)).toBe("1");
  });

  it("/auth/test-pass redeems the combos test code", async () => {
    const fetchMock = vi.fn(async () => okJson({ pass: "FR", expiresAt: null }));
    vi.stubGlobal("fetch", fetchMock);
    at("shop-test.momentspackaging.com", "/auth/test-pass", "#code=C2&next=%2Fdeals");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/deals"));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/test-pass\/redeem$/);
    expect(JSON.parse(String(init.body))).toEqual({ code: "C2" });
  });

  it("a refused callback code: a plain error, no pass", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 400 })));
    at("shop-test.momentspackaging.com", "/auth/test-callback", "#code=BAD&next=%2Fdeals");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(window.localStorage.getItem(TEST_PASS_KEY)).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("staff-test", () => {
  it("the bar and the app; no test pass check (the admin pages check the staff session)", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    at("staff-test.momentspackaging.com", "/admin/combos");
    render(<TestPlatformGate><p>THE APP</p></TestPlatformGate>);
    expect(screen.getByText("THE APP")).toBeTruthy();
    expect(screen.getByText("Test platform")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("signed out admin pages go to the live staff site deep link", () => {
    at("staff-test.momentspackaging.com", "/admin/orders");
    expect(staffLinkFor("/admin/orders")).toBe(
      "https://staff.momentspackaging.com/?go=test-shop-admin&path=%2Fadmin%2Forders",
    );
    expect(staffLinkFor("/combos-test")).toBe("https://staff.momentspackaging.com/?go=combos-test");
    expect(staffLinkFor("/admin/login")).toBe(
      "https://staff.momentspackaging.com/?go=test-shop-admin&path=%2Fadmin",
    );
  });

  it("the live shop's admin keeps the normal staff link", () => {
    at("momentspackaging.com", "/admin/orders");
    expect(staffLinkFor("/admin/orders")).toBe(
      "https://staff.momentspackaging.com/?next=https%3A%2F%2Fmomentspackaging.com%2Fadmin%2Forders",
    );
  });
});
