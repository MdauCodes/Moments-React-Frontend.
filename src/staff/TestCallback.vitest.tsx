import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import TestCallback from "./TestCallback";
import { STAFF_SESSION_KEY } from "./staffApi";

const replace = vi.fn();

function at(hash: string) {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      pathname: "/auth/test-callback",
      search: "",
      hash,
      href: `http://localhost:3000/auth/test-callback${hash}`,
      hostname: "localhost",
      origin: "http://localhost:3000",
      protocol: "http:",
      host: "localhost:3000",
      replace,
      assign: vi.fn(),
    },
  });
}

const answer = {
  accessToken: "a.b.c",
  refreshToken: "r1",
  user: { email: "x@y.z", roles: ["ROLE_STAFF"] },
  staff: { staffRoleName: "SUPER_ADMIN", permissions: ["PERM_TEST_PLATFORM"] },
};

beforeEach(() => {
  window.localStorage.clear();
  replace.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("/auth/test-callback", () => {
  it("posts the code, stores the staff session, then goes to next", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    at("#code=C1&next=%2Fadmin%2Forders");
    render(<TestCallback />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/orders"));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/auth\/test-handoff$/);
    expect(JSON.parse(String(init.body))).toEqual({ code: "C1" });
    const stored = JSON.parse(window.localStorage.getItem(STAFF_SESSION_KEY) ?? "{}");
    expect(stored).toEqual(answer);
  });

  it("only allows paths on this site", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(answer), { status: 200 })));
    at("#code=C1&next=https%3A%2F%2Fevil.com");
    render(<TestCallback />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });

  it("a refused code shows a plain error with a link to the staff site", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 400 })));
    at("#code=BAD&next=%2Fadmin");
    render(<TestCallback />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    const link = screen.getByRole("link", { name: "Switch app" });
    expect(link.getAttribute("href")).toBe("https://staff.momentspackaging.com/");
    expect(replace).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(STAFF_SESSION_KEY)).toBeNull();
  });

  it("an account with no admin role on the test shop: a plain message, no redirect", async () => {
    const noAdmin = { accessToken: "a.b.c", refreshToken: "r1", user: { email: "x@y.z", roles: ["ROLE_CUSTOMER"] }, staff: {} };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(noAdmin), { status: 200 })));
    at("#code=C1&next=%2Fadmin");
    render(<TestCallback />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(
      screen.getByText(
        "Your account can open the test platform but has no admin role on the test shop. Ask an administrator.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Switch app" }).getAttribute("href")).toBe(
      "https://staff.momentspackaging.com/",
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(replace).not.toHaveBeenCalled();
  });

  it("no code: the error at once, no call", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    at("");
    render(<TestCallback />);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
