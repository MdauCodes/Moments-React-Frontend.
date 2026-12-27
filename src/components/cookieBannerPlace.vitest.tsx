import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/marketingAttribution", () => ({ isTaggedCampaignSession: () => true }));

import { CookieConsent } from "@/components/CookieConsent";
import { ComboPageBar } from "@/components/combos/ComboPageBar";

afterEach(cleanup);

it("a first visitor from an ad sees the cookie question above the phone tab bar, not on top of it", async () => {
  window.localStorage.clear();
  render(<CookieConsent />, { wrapper: MemoryRouter });
  const banner = await screen.findByRole("dialog", { name: "Cookie consent" });
  expect(banner.getAttribute("style")).toContain("var(--bottom-nav-height");
  expect(banner.getAttribute("style")).toContain("var(--combo-bar-height");
  expect(banner.className).not.toContain("bottom-0");
});

it("a combo page's bar tells the cookie question how high it is, only while it is there", () => {
  const height = () => document.documentElement.style.getPropertyValue("--combo-bar-height");
  const view = render(<ComboPageBar>x</ComboPageBar>);
  expect(height()).toMatch(/px$/);
  view.unmount();
  expect(height()).toBe("");
});
