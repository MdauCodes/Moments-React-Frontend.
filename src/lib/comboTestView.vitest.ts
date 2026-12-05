import { beforeEach, describe, expect, it } from "vitest";
import {
  DEVICES, bezelFor, canRotate, deviceById, deviceView, hidePane, isFolded, layoutForKey, readDeviceChoice, readLayout, saveDeviceChoice,
  saveLayout, widenPane,
} from "./comboTestView";

describe("pane state", () => {
  beforeEach(() => window.localStorage.clear());
  it("widen takes the width; hide folds the pane and widens the other", () => {
    expect(widenPane("customer")).toBe("customer");
    expect(hidePane("customer")).toBe("staff");
    expect(hidePane("staff")).toBe("customer");
  });
  it("folded: the pane that is not wide", () => {
    expect(isFolded("both", "customer")).toBe(false);
    expect(isFolded("staff", "customer")).toBe(true);
    expect(isFolded("staff", "staff")).toBe(false);
  });
  it("keys: Ctrl+1, Ctrl+2, Ctrl+0, Alt as well; nothing else", () => {
    expect(layoutForKey({ key: "1", ctrlKey: true })).toBe("customer");
    expect(layoutForKey({ key: "2", ctrlKey: true })).toBe("staff");
    expect(layoutForKey({ key: "0", ctrlKey: true })).toBe("both");
    expect(layoutForKey({ key: "2", ctrlKey: false, altKey: true })).toBe("staff");
    expect(layoutForKey({ key: "1", ctrlKey: false })).toBeNull();
    expect(layoutForKey({ key: "3", ctrlKey: true })).toBeNull();
    expect(layoutForKey({ key: "1", ctrlKey: true, shiftKey: true })).toBeNull();
  });
  it("remembered in the browser; half each when nothing is kept", () => {
    expect(readLayout()).toBe("both");
    saveLayout("staff");
    expect(readLayout()).toBe("staff");
    window.localStorage.setItem("mpk_combos_test_layout", "weird");
    expect(readLayout()).toBe("both");
  });
  it("device choice remembered, unknown values fall back", () => {
    expect(readDeviceChoice()).toEqual({ device: "iphone17promax", rotated: false, zoom: "fit" });
    saveDeviceChoice({ device: "ipad", rotated: true, zoom: 75 });
    expect(readDeviceChoice()).toEqual({ device: "ipad", rotated: true, zoom: 75 });
    window.localStorage.setItem("mpk_combos_test_device", JSON.stringify({ device: "nokia", zoom: 33 }));
    expect(readDeviceChoice()).toEqual({ device: "iphone17promax", rotated: false, zoom: "fit" });
  });
});

describe("device scaling", () => {
  const pro = deviceById("iphone17promax");
  it("true sizes", () => {
    const sizes = Object.fromEntries(DEVICES.map((d) => [d.id, `${d.width}x${d.height}`]));
    expect(sizes).toMatchObject({ iphone17promax: "440x956", iphone17: "402x874", android: "360x800", ipad: "834x1194", ipadLand: "1194x834", laptop: "1280x800" });
  });
  it("fit shrinks the whole device and frame into the box, never cut off", () => {
    const v = deviceView(pro, false, "fit", { width: 600, height: 800 });
    const b = bezelFor("phone");
    expect(v.scale).toBeCloseTo(800 / (956 + 2 * b), 5);
    expect(v.outerHeight).toBeLessThanOrEqual(800);
    expect(v.outerWidth).toBeLessThanOrEqual(600);
    expect(v.caption).toBe(`440 x 956, ${Math.round(v.scale * 100)}%`);
  });
  it("fit is limited by the narrow side too", () => {
    const v = deviceView(deviceById("laptop"), false, "fit", { width: 500, height: 2000 });
    expect(v.outerWidth).toBeLessThanOrEqual(500);
    expect(v.scale).toBeCloseTo(500 / (1280 + 2 * bezelFor("laptop")), 5);
  });
  it("fit never grows past 100%", () => {
    expect(deviceView(pro, false, "fit", { width: 5000, height: 5000 }).scale).toBe(1);
  });
  it("fixed zoom ignores the box", () => {
    const v = deviceView(pro, false, 50, { width: 100, height: 100 });
    expect(v.scale).toBe(0.5);
    expect(v.caption).toBe("440 x 956, 50%");
  });
  it("rotate turns phones and tablets, not laptops", () => {
    expect(deviceView(pro, true, 100, { width: 0, height: 0 })).toMatchObject({ width: 956, height: 440 });
    expect(canRotate(deviceById("laptop"))).toBe(false);
    expect(deviceView(deviceById("laptop"), true, 100, { width: 0, height: 0 })).toMatchObject({ width: 1280, height: 800 });
  });
  it("fit width takes the box at 100%", () => {
    expect(deviceView(deviceById("fit"), false, 50, { width: 700.6, height: 900 })).toMatchObject({ width: 700, height: 900, scale: 1 });
  });
  it("an unmeasured box still gives a usable scale", () => {
    expect(deviceView(pro, false, "fit", { width: 0, height: 0 }).scale).toBe(1);
  });
});
