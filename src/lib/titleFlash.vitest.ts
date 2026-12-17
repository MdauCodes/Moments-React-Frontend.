import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startTitleFlash } from "@/lib/titleFlash";

beforeEach(() => { vi.useFakeTimers(); document.title = "Staff | Orders"; });
afterEach(() => vi.useRealTimers());

describe("titleFlash", () => {
  it("flashes and restores the real title", () => {
    const stop = startTitleFlash("(1) NEW ORDER!");
    vi.advanceTimersByTime(800);
    expect(document.title).toBe("(1) NEW ORDER!");
    vi.advanceTimersByTime(800);
    expect(document.title).toBe("Staff | Orders");
    stop();
    expect(document.title).toBe("Staff | Orders");
  });

  it("with two flashes, stopping in either order never leaves a flash text behind", () => {
    const a = startTitleFlash("(1) NEW ORDER!");
    vi.advanceTimersByTime(800);
    expect(document.title).toBe("(1) NEW ORDER!");
    const b = startTitleFlash("(2) NEW RETURN!");
    vi.advanceTimersByTime(1600);
    a();
    vi.advanceTimersByTime(800);
    b();
    expect(document.title).toBe("Staff | Orders");
    vi.advanceTimersByTime(5000);
    expect(document.title).toBe("Staff | Orders");
  });
});
