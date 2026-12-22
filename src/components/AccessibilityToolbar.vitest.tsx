import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const prefs = { fontScale: 1, lineHeightLevel: 0 };
vi.mock("@/contexts/AccessibilityContext", () => ({
  FONT_SCALE_MIN: 0.8, FONT_SCALE_MAX: 1.5,
  useAccessibility: () => new Proxy({ prefs }, { get: (t, k) => (k === "prefs" ? t.prefs : () => {}) }),
}));
vi.mock("@/components/ReadingMask", () => ({ ReadingMask: () => null }));

import { AccessibilityToolbar } from "./AccessibilityToolbar";

afterEach(cleanup);
const at = (path: string) => render(<MemoryRouter initialEntries={[path]}><nav aria-label="Primary"><button>More</button></nav><button>Text size item</button><AccessibilityToolbar /></MemoryRouter>);
const ask = () => act(() => { window.dispatchEvent(new Event("mpk:open-text-size")); });

describe("Text size", () => {
  it("hides the round button on phones on the home page and combo pages only", () => {
    for (const [path, hidden] of [["/", true], ["/combos/juice", true], ["/combos", false], ["/products", false]] as const) {
      at(path);
      expect(screen.getByRole("button", { name: "Accessibility options" }).className.includes("max-md:hidden")).toBe(hidden);
      cleanup();
    }
  });

  it("the event opens the panel, moves focus in, and gives it back on close", () => {
    at("/combos/juice");
    const opener = screen.getByRole("button", { name: "Text size item" });
    opener.focus();
    ask();
    const close = screen.getByRole("button", { name: "Close accessibility settings" });
    expect(screen.getByRole("dialog").className).toContain("max-md:fixed");
    expect(document.activeElement).toBe(close);
    fireEvent.click(close);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("when the menu item that asked is gone, focus goes back to the menu button", () => {
    at("/");
    const opener = document.body.appendChild(document.createElement("button"));
    opener.focus();
    ask();
    opener.remove();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "More" }));
  });
});
