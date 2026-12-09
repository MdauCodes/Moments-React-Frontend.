import { describe, expect, it, beforeEach } from "vitest";
import {
  DEFAULT_BUTTON_TEXT, FONTS, PRESETS, PRESET_KEYS, autoTextColor, backgroundCss, buttonTextOf, contrastRatio, contrastWarning, fontQuery,
  fontWeightFor, fontsNeeded, isCustom, parseHex, presetLook, pushRecent, readLook, readRecentColors, rememberRecentColor, resolveLook, sizePx,
  alignFor, type ComboLook,
} from "./comboLook";

describe("look resolution", () => {
  it("an old combo with only bannerStyle gets that preset", () => {
    expect(resolveLook({ bannerStyle: "FRESH" })).toEqual(PRESETS.FRESH);
    expect(resolveLook({ bannerStyle: " warm " }).colors.bg).toBe(PRESETS.WARM.colors.bg);
  });
  it("nothing or an unknown style falls back to Bold clay", () => {
    expect(resolveLook({})).toEqual(PRESETS.BOLD);
    expect(resolveLook({ bannerStyle: "NEON", bannerLook: null })).toEqual(PRESETS.BOLD);
    expect(resolveLook({ bannerLook: "not json" })).toEqual(PRESETS.BOLD);
  });
  it("bannerLook wins over bannerStyle and fills missing parts from its own preset", () => {
    const l = resolveLook({ bannerStyle: "BOLD", bannerLook: { preset: "NIGHT", fonts: { headline: "anton" } } });
    expect(l.preset).toBe("NIGHT");
    expect(l.fonts).toEqual({ headline: "anton", body: PRESETS.NIGHT.fonts.body });
    expect(l.colors.bg).toBe(PRESETS.NIGHT.colors.bg);
    expect(l.headlineCaps).toBe(true);
  });
  it("reads a look sent as JSON text", () => {
    const raw = JSON.stringify({ ...PRESETS.CLEAN, align: "center", colors: { ...PRESETS.CLEAN.colors, headline: "#ff0000" } });
    const l = resolveLook({ bannerLook: raw });
    expect(l.align).toBe("center");
    expect(l.colors.headline).toBe("#FF0000");
  });
  it("throws away unknown values but keeps the rest", () => {
    const l = readLook({ fonts: { headline: "comic", body: "poppins" }, sizes: { headline: "XXL", badge: "S" }, align: "middle", shade: "strong",
      headlineWeight: "heavy", colors: { bg: "red", headline: "#123" }, fine: { headline: 200, line: 50, badge: 100 }, phone: { headlineSize: "S", align: "up" } }, PRESETS.BOLD);
    expect(l.fonts).toEqual({ headline: PRESETS.BOLD.fonts.headline, body: "poppins" });
    expect(l.sizes.headline).toBe(PRESETS.BOLD.sizes.headline);
    expect(l.sizes.badge).toBe("S");
    expect(l.align).toBe("left");
    expect(l.shade).toBe("strong");
    expect(l.headlineWeight).toBe("black");
    expect(l.colors.bg).toBe(PRESETS.BOLD.colors.bg);
    expect(l.colors.headline).toBe("#112233");
    expect(l.colors.bg2).toBeUndefined();
    expect(l.fine).toEqual({ headline: 130, line: 70 });
    expect(l.phone).toEqual({ headlineSize: "S" });
  });
  it("custom only when something differs from the preset", () => {
    const l = presetLook("SUNRISE");
    expect(isCustom(l)).toBe(false);
    expect(isCustom({ ...l, phone: { align: "left" } })).toBe(false);
    expect(isCustom({ ...l, align: "left" })).toBe(true);
    expect(isCustom({ ...l, fine: { line: 110 } })).toBe(true);
    const { preset: _p, ...noPreset } = l;
    expect(isCustom(noPreset as ComboLook)).toBe(true);
  });
  it("every preset is readable: headline and button words pass the contrast check", () => {
    for (const k of PRESET_KEYS) {
      const c = PRESETS[k].colors;
      const stops = [c.bg, c.bg2, c.bg3].filter(Boolean) as string[];
      expect(contrastWarning(c.headline, stops, true), `${k} headline`).toBeNull();
      expect(contrastWarning(c.buttonText, [c.button]), `${k} button`).toBeNull();
    }
  });
  it("eight presets: the four old ones and four new", () => {
    expect(PRESET_KEYS).toEqual(["BOLD", "FRESH", "WARM", "DARK", "SUNRISE", "LIME", "NIGHT", "CLEAN"]);
  });
});

describe("colour hex parsing", () => {
  it("takes 3 and 6 digit hex, with or without #, any case", () => {
    expect(parseHex("#abc")).toBe("#AABBCC");
    expect(parseHex("abc")).toBe("#AABBCC");
    expect(parseHex(" #1f6B45 ")).toBe("#1F6B45");
    expect(parseHex("1F6B45")).toBe("#1F6B45");
  });
  it("drops see-through from 4 and 8 digit hex", () => {
    expect(parseHex("#abcd")).toBe("#AABBCC");
    expect(parseHex("#11223344")).toBe("#112233");
  });
  it("takes rgb()", () => {
    expect(parseHex("rgb(31, 107, 69)")).toBe("#1F6B45");
    expect(parseHex("rgba(255,255,255,0.5)")).toBe("#FFFFFF");
    expect(parseHex("rgb(300, 0, 0)")).toBeNull();
  });
  it("refuses what is not a colour", () => {
    for (const v of ["", "#12", "#12345", "zzzzzz", "red", "#1234567", null, undefined]) expect(parseHex(v as string)).toBeNull();
  });
});

describe("contrast check", () => {
  it("black on white is 21, same on same is 1", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#777777", "#777777")).toBeCloseTo(1, 5);
  });
  it("warns in plain words, darker on light backgrounds, lighter on dark ones", () => {
    expect(contrastWarning("#EEEEEE", ["#FFFFFF"])).toBe("Hard to read on this background. Try a darker colour.");
    expect(contrastWarning("#222222", ["#000000"])).toBe("Hard to read on this background. Try a lighter colour.");
    expect(contrastWarning("#000000", ["#FFFFFF"])).toBeNull();
  });
  it("big words need less contrast than small", () => {
    // #888 on white is about 3.5: fine for a headline, too light for small words.
    expect(contrastWarning("#888888", ["#FFFFFF"], true)).toBeNull();
    expect(contrastWarning("#888888", ["#FFFFFF"], false)).not.toBeNull();
  });
  it("checks every stop of a gradient", () => {
    expect(contrastWarning("#FFFFFF", ["#000000", "#FFFF00"], true)).not.toBeNull();
  });
  it("Auto picks dark words on light, light words on dark", () => {
    expect(autoTextColor(["#FFFFFF"])).toBe("#1A1A1A");
    expect(autoTextColor(["#0F172A", "#312E81"])).toBe("#FFFFFF");
  });
});

describe("drawing helpers", () => {
  it("background is solid or a gradient in the chosen direction", () => {
    expect(backgroundCss({ ...PRESETS.CLEAN.colors })).toBe("#FFFFFF");
    expect(backgroundCss({ ...PRESETS.SUNRISE.colors })).toBe("linear-gradient(135deg, #E85A3A, #D93368, #6B3FD0)");
    expect(backgroundCss({ ...PRESETS.NIGHT.colors, gradientDir: "right" })).toMatch(/^linear-gradient\(to right,/);
  });
  it("sizes grow from S to XL, use the fine percent, and the phone's own headline size", () => {
    const l = presetLook("BOLD");
    const sizes = (["S", "M", "L", "XL"] as const).map((s) => sizePx({ ...l, sizes: { ...l.sizes, line: s } }, "line", "wide"));
    expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
    expect(sizePx({ ...l, fine: { line: 130 } }, "line", "wide")).toBeGreaterThan(sizePx(l, "line", "wide"));
    expect(sizePx({ ...l, phone: { headlineSize: "S" } }, "headline", "phone")).toBeLessThan(sizePx(l, "headline", "phone"));
    expect(sizePx({ ...l, phone: { headlineSize: "S" } }, "headline", "wide")).toBe(sizePx(l, "headline", "wide"));
    expect(alignFor({ ...l, phone: { align: "center" } }, "phone")).toBe("center");
    expect(alignFor({ ...l, phone: { align: "center" } }, "wide")).toBe("left");
  });
  it("fonts: only real weights, only the weights needed", () => {
    expect(fontWeightFor("anton", "black")).toBe(400);
    expect(fontWeightFor("caveat", "black")).toBe(700);
    expect(fontWeightFor("poppins", "black")).toBe(900);
    expect(fontQuery("bebas", [900])).toBe("family=Bebas+Neue");
    expect(fontQuery("playfair", [700, 400, 700])).toBe("family=Playfair+Display:wght@400;700");
    const l = presetLook("NIGHT");
    expect(fontsNeeded(l)).toEqual(["family=Bebas+Neue", "family=Karla:wght@400;700"]);
    expect(fontsNeeded({ ...l, fonts: { headline: "poppins", body: "poppins" }, headlineWeight: "black" })).toEqual(["family=Poppins:wght@400;700;900"]);
    expect(Object.keys(FONTS)).toHaveLength(8);
  });
  it("button words: staff's own or the default, cut to 24", () => {
    expect(buttonTextOf({ buttonText: null })).toBe(DEFAULT_BUTTON_TEXT);
    expect(buttonTextOf({ buttonText: "  Order the set " })).toBe("Order the set");
    expect(buttonTextOf({ buttonText: "x".repeat(30) })).toHaveLength(24);
  });
});

describe("last colours used", () => {
  beforeEach(() => window.localStorage.clear());
  it("newest first, never twice, at most 8", () => {
    let list: string[] = [];
    for (let i = 0; i < 10; i++) list = pushRecent(list, `#00000${i}`);
    expect(list).toHaveLength(8);
    expect(list[0]).toBe("#000009");
    expect(pushRecent(list, "#000005")[0]).toBe("#000005");
    expect(pushRecent(list, "#000005")).toHaveLength(8);
    expect(pushRecent(list, "nope")).toEqual(list);
  });
  it("kept in the browser", () => {
    rememberRecentColor("#abc");
    rememberRecentColor("#123456");
    expect(readRecentColors()).toEqual(["#123456", "#AABBCC"]);
  });
});
