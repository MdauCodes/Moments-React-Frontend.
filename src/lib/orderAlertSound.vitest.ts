import { afterEach, describe, expect, it, vi } from "vitest";
import { startOrderAlertSound, stopOrderAlertSound } from "./orderAlertSound";

afterEach(() => vi.useRealTimers());

describe("orderAlertSound ref count", () => {
  it("keeps ringing until the last alert stops", () => {
    vi.useFakeTimers();
    const clear = vi.spyOn(globalThis, "clearInterval");
    startOrderAlertSound();
    startOrderAlertSound();
    stopOrderAlertSound();
    expect(clear).not.toHaveBeenCalled();
    stopOrderAlertSound();
    expect(clear).toHaveBeenCalledTimes(1);
    stopOrderAlertSound(); // extra stop is harmless
  });
});
