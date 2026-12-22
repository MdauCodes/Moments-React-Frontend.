import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

let activeMs = 0;
vi.mock("@/hooks/useEngagementClock", () => ({ useActiveMs: () => activeMs }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ emailCaptureEnabled: false }) }));
vi.mock("@/components/WelcomeStarterModal", () => ({ WelcomeStarterModal: () => <p>welcome offer</p> }));

import { ACTIVE_DWELL_MS, recordAddedToCart, recordPageView } from "@/lib/engagementSignals";
import { EngagementPrompts } from "./EngagementPrompts";

const ui = () => <MemoryRouter initialEntries={["/products"]}><EngagementPrompts /></MemoryRouter>;
let now = 0;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  recordPageView(); // an earlier page, so this is not the first
  activeMs = 0;
  now = 1_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => now);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/** One more tick of the visible-tab clock, long after the page settled. */
function tick(view: ReturnType<typeof render>) {
  now += 10_000;
  activeMs += ACTIVE_DWELL_MS;
  view.rerender(ui());
}

describe("welcome pop-up and the cart", () => {
  it("stays shut with nothing in the cart, then opens once something is added", async () => {
    const view = render(ui());
    tick(view);
    tick(view);
    await Promise.resolve();
    expect(screen.queryByText("welcome offer")).toBeNull();
    recordAddedToCart();
    tick(view);
    expect(await screen.findByText("welcome offer")).toBeTruthy();
  });
});
