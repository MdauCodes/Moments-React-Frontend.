import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/marketingAttribution", () => ({ isTaggedCampaignSession: () => true }));

import { CookieConsent } from "@/components/CookieConsent";

afterEach(cleanup);

it("a first visitor from an ad sees the cookie question above the phone tab bar, not on top of it", async () => {
  window.localStorage.clear();
  render(<CookieConsent />, { wrapper: MemoryRouter });
  const banner = await screen.findByRole("dialog", { name: "Cookie consent" });
  expect(banner.getAttribute("style")).toContain("var(--bottom-nav-height");
  expect(banner.className).not.toContain("bottom-0");
});
