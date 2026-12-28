import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ itemCount: 0 }) }));
vi.mock("@/hooks/useCartBump", () => ({ useCartBump: () => false }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ whatsappNumber: "254700000000" }) }));
vi.mock("@/lib/metaEvents", () => ({ metaContact: vi.fn() }));

import { BottomNav } from "./BottomNav";

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const show = (path: string) => render(<MemoryRouter initialEntries={[path]}><BottomNav /></MemoryRouter>);
afterEach(cleanup);

describe("bottom bar", () => {
  it("has Combos where Track was, lit on combo pages", () => {
    show("/combos/coffee");
    const bar = screen.getByRole("navigation", { name: "Primary" });
    const combos = within(bar).getByRole("link", { name: "Combos" });
    expect(combos.getAttribute("href")).toBe("/combos");
    expect(combos.getAttribute("aria-current")).toBe("page");
    expect(within(bar).queryByRole("link", { name: /Track/ })).toBeNull();
  });

  it("has a WhatsApp tab to the shop's number", () => {
    show("/");
    const bar = screen.getByRole("navigation", { name: "Primary" });
    const chat = within(bar).getByRole("link", { name: "Chat with us on WhatsApp" });
    expect(chat.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/254700000000\?text=Hi/);
    expect(chat.textContent).toBe("WhatsApp");
    expect([...bar.children].map((el) => el.textContent)).toEqual(["Home", "Shop", "Combos", "Cart", "WhatsApp", "More"]);
  });

  it("puts Track order first in More", () => {
    show("/");
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = screen.getByRole("dialog");
    const first = [...sheet.querySelectorAll("a[href], button")].filter((el) => el.textContent !== "Close")[0];
    expect(first?.textContent).toBe("Track order");
    expect(first?.getAttribute("href")).toBe("/orders/track");
  });

  it("Text size closes the sheet, then asks for the panel", async () => {
    let sheetOpenWhenAsked: boolean | null = null;
    const heard = vi.fn(() => { sheetOpenWhenAsked = screen.queryByRole("dialog") !== null; });
    window.addEventListener("mpk:open-text-size", heard);
    show("/");
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: "Text size" }));
    await waitFor(() => expect(heard).toHaveBeenCalledTimes(1));
    expect(sheetOpenWhenAsked).toBe(false);
    window.removeEventListener("mpk:open-text-size", heard);
  });
});
