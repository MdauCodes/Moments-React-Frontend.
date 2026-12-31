import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { YearEndGreeting, useYearEnd } from "./YearEndGreeting";
import { greetingWindow } from "@/lib/yearEnd";

vi.mock("@/contexts/AccessibilityContext", () => ({
  useAccessibility: () => ({ prefs: { reduceMotion: false } }),
}));

function mockMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

function Shop() {
  return useYearEnd() ? <YearEndGreeting /> : null;
}

const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const button = (name: string) => screen.getByRole("button", { name });
const message = () => document.querySelector(".year-toast__copy[data-active=true]")?.textContent;

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-31T08:00:00+03:00"));
  mockMotion(false);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("2026 thank-you", () => {
  it("changes on Nairobi midnight and never repeats next December", () => {
    vi.setSystemTime(new Date("2026-12-30T20:59:59Z"));
    render(<Shop />);
    expect(message()).toBeUndefined();
    tick(1000);
    expect(message()).toContain("How was your 2026?");
    tick(7 * 86400000);
    expect(message()).toBeUndefined();
    expect(greetingWindow(Date.parse("2027-12-31T10:00:00Z")).active).toBe(false);
  });
  it("replays after an earlier visit and keeps the first line until the logo lands", () => {
    sessionStorage.setItem("moments:2026-toast", "seen");
    const shell = document.createElement("div");
    shell.id = "mpk-orb";
    shell.dataset.opening = "";
    document.body.append(shell);
    render(<Shop />);
    tick(6000);
    expect(message()).toContain("How was");
    shell.remove();
    act(() => { window.dispatchEvent(new Event("mpk:opening-done")); });
    tick(2299);
    expect(message()).toContain("How was");
    tick(1);
    expect(message()).toContain("Ours was better");
  });
  it("can pause, resume, finish once, replay and dismiss across shop pages", () => {
    const first = render(<Shop />);
    fireEvent.click(button("Pause greeting"));
    tick(20000);
    expect(message()).toContain("How was");
    fireEvent.click(button("Resume greeting"));
    for (const line of ["Ours was better", "Staff", "Suppliers", "customers", "Happy 2027"]) {
      tick(3200);
      expect(message()).toContain(line);
    }
    first.unmount();
    const second = render(<Shop />);
    expect(message()).toContain("Happy 2027");
    fireEvent.click(button("Replay greeting"));
    expect(message()).toContain("How was");
    fireEvent.click(button("Dismiss greeting"));
    second.unmount();
    render(<Shop />);
    expect(message()).toBeUndefined();
  });
  it("shows a single static wish for reduced motion", () => {
    mockMotion(true);
    render(<Shop />);
    expect(message()).toContain("Happy 2027");
    expect(screen.queryByRole("button", { name: "Pause greeting" })).toBeNull();
  });
});
