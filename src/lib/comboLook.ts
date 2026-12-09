// How a combo banner looks: fonts, sizes, colours, alignment. One module holds the shape the store keeps
// (combo.bannerLook, saved as JSON), the eight quick styles, and resolveLook(), which turns any combo into a full
// look: its own bannerLook when there is one, else the old bannerStyle preset, so older combos still render.

export type FontKey = "fraunces" | "karla" | "anton" | "bebas" | "poppins" | "playfair" | "baloo" | "caveat";
export type SizeStep = "S" | "M" | "L" | "XL";
export type SizeGroup = "headline" | "line" | "badge" | "price" | "button";
export type HeadlineWeight = "regular" | "bold" | "black";
export type GradientDir = "right" | "down" | "down-right" | "up-right";
export type LookAlign = "left" | "center";
export type LookShade = "none" | "light" | "strong";
export type PresetKey = "BOLD" | "FRESH" | "WARM" | "DARK" | "SUNRISE" | "LIME" | "NIGHT" | "CLEAN";

export interface LookColors {
  bg: string;
  bg2?: string;
  bg3?: string;
  gradientDir?: GradientDir;
  headline: string;
  body: string;
  accent: string;
  button: string;
  buttonText: string;
}

/** What the store keeps in combo.bannerLook. Colours are #RRGGBB. */
export interface ComboLook {
  preset?: PresetKey;
  fonts: { headline: FontKey; body: FontKey };
  sizes: Record<SizeGroup, SizeStep>;
  /** Fine size per word group, 70 to 130 percent; missing means 100. */
  fine?: Partial<Record<SizeGroup, number>>;
  headlineWeight: HeadlineWeight;
  headlineCaps: boolean;
  colors: LookColors;
  align: LookAlign;
  shade: LookShade;
  /** Left out when the phone looks the same. */
  phone?: { headlineSize?: SizeStep; align?: LookAlign };
}

export const FONT_KEYS: readonly FontKey[] = ["fraunces", "karla", "anton", "bebas", "poppins", "playfair", "baloo", "caveat"];
export const SIZE_STEPS: readonly SizeStep[] = ["S", "M", "L", "XL"];
export const SIZE_GROUPS: readonly SizeGroup[] = ["headline", "line", "badge", "price", "button"];
export const SIZE_GROUP_LABEL: Record<SizeGroup, string> = {
  headline: "Headline", line: "Selling line", badge: "Badge", price: "Price", button: "Button",
};
export const GRADIENT_DIRS: readonly GradientDir[] = ["right", "down", "down-right", "up-right"];
export const GRADIENT_DIR_LABEL: Record<GradientDir, string> = { right: "Left to right", down: "Top to bottom", "down-right": "Corner down", "up-right": "Corner up" };
const GRADIENT_CSS: Record<GradientDir, string> = { right: "to right", down: "to bottom", "down-right": "135deg", "up-right": "45deg" };

export interface FontInfo {
  label: string;
  /** A few words staff read to choose. */
  note: string;
  family: string;
  /** The Google Fonts family name; null when the shop already loads it. */
  google: string;
  weights: readonly number[];
  /** Fonts that look best with tighter or looser lines. */
  lineHeight: number;
}

export const FONTS: Record<FontKey, FontInfo> = {
  fraunces: { label: "Fraunces", note: "the shop's own serif", family: '"Fraunces", Georgia, serif', google: "Fraunces", weights: [400, 700, 900], lineHeight: 1.08 },
  karla: { label: "Karla", note: "the shop's own sans", family: '"Karla", "Inter", system-ui, sans-serif', google: "Karla", weights: [400, 700, 800], lineHeight: 1.12 },
  anton: { label: "Anton", note: "bold and tall", family: '"Anton", "Arial Narrow", sans-serif', google: "Anton", weights: [400], lineHeight: 1.05 },
  bebas: { label: "Bebas Neue", note: "poster", family: '"Bebas Neue", "Arial Narrow", sans-serif', google: "Bebas Neue", weights: [400], lineHeight: 1.0 },
  poppins: { label: "Poppins", note: "modern", family: '"Poppins", system-ui, sans-serif', google: "Poppins", weights: [400, 700, 900], lineHeight: 1.12 },
  playfair: { label: "Playfair Display", note: "elegant", family: '"Playfair Display", Georgia, serif', google: "Playfair Display", weights: [400, 700, 900], lineHeight: 1.1 },
  baloo: { label: "Baloo 2", note: "friendly", family: '"Baloo 2", system-ui, sans-serif', google: "Baloo 2", weights: [400, 700, 800], lineHeight: 1.05 },
  caveat: { label: "Caveat", note: "handwritten", family: '"Caveat", cursive', google: "Caveat", weights: [400, 700], lineHeight: 1.0 },
};

const WEIGHT_NUM: Record<HeadlineWeight, number> = { regular: 400, bold: 700, black: 900 };

/** The weight the font really has that is nearest to the one asked for (never a smeared fake bold). */
export function fontWeightFor(font: FontKey, weight: HeadlineWeight | number): number {
  const want = typeof weight === "number" ? weight : WEIGHT_NUM[weight];
  const ws = FONTS[font].weights;
  return ws.reduce((best, w) => (Math.abs(w - want) < Math.abs(best - want) ? w : best), ws[0]);
}

/** The Google Fonts css2 query for one font and the weights a banner needs; null when nothing to load. */
export function fontQuery(font: FontKey, weights: readonly number[]): string {
  const f = FONTS[font];
  const ws = [...new Set(weights.map((w) => fontWeightFor(font, w)))].sort((a, b) => a - b);
  const name = f.google.replace(/ /g, "+");
  return f.weights.length === 1 ? `family=${name}` : `family=${name}:wght@${ws.join(";")}`;
}

/** Every font file a look needs: the headline at its weight, the other words at regular and bold. */
export function fontsNeeded(look: ComboLook): string[] {
  const byFont = new Map<FontKey, number[]>();
  const add = (f: FontKey, w: number) => byFont.set(f, [...(byFont.get(f) ?? []), w]);
  add(look.fonts.headline, WEIGHT_NUM[look.headlineWeight]);
  add(look.fonts.body, 400);
  add(look.fonts.body, 700);
  return [...byFont.entries()].map(([f, ws]) => fontQuery(f, ws));
}

const loadedFonts = new Set<string>();

function addStylesheet(query: string) {
  if (typeof document === "undefined" || loadedFonts.has(query)) return;
  loadedFonts.add(query);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;
  link.dataset.comboFont = "1";
  document.head.appendChild(link);
}

/** Loads the font files a banner needs, each once per page. */
export function ensureLookFonts(look: ComboLook): void {
  for (const q of fontsNeeded(look)) addStylesheet(q);
}

/** Loads only the letters of a font's own name, so the font buttons show each face for a few bytes. */
export function ensureFontSample(font: FontKey): void {
  const f = FONTS[font];
  addStylesheet(`${fontQuery(font, [f.weights[f.weights.length > 1 ? 1 : 0]])}&text=${encodeURIComponent(f.label)}`);
}

// ---------------------------------------------------------------- sizes

/** Largest headline in px for each step, on a phone and on wider screens (it shrinks to fit from there). */
const HEADLINE_PX: Record<"phone" | "wide", Record<SizeStep, number>> = {
  phone: { S: 20, M: 24, L: 28, XL: 33 },
  wide: { S: 22, M: 27, L: 32, XL: 38 },
};
const GROUP_PX: Record<Exclude<SizeGroup, "headline">, Record<SizeStep, number>> = {
  line: { S: 13, M: 14, L: 16, XL: 18 },
  badge: { S: 12, M: 14, L: 16, XL: 19 },
  price: { S: 24, M: 30, L: 34, XL: 40 },
  button: { S: 13, M: 14, L: 16, XL: 18 },
};
/** The smallest the headline is shrunk to: still easy to read on a phone. */
export const MIN_HEADLINE_PX = { phone: 16, wide: 18 } as const;
export const HEADLINE_LINES = 3;

export function clampFine(p: number | null | undefined): number {
  const n = Number(p);
  if (!Number.isFinite(n)) return 100;
  return Math.min(130, Math.max(70, Math.round(n)));
}

export type LookDevice = "phone" | "wide";

/** Font size in px for a word group, with the fine percent and the phone's own headline size applied. */
export function sizePx(look: ComboLook, group: SizeGroup, device: LookDevice, big = false): number {
  const step = group === "headline" && device === "phone" && look.phone?.headlineSize ? look.phone.headlineSize : look.sizes[group];
  const base = group === "headline" ? HEADLINE_PX[device][step] : GROUP_PX[group][step];
  const scale = (big ? (group === "headline" || group === "price" ? 1.25 : 1.1) : 1) * (clampFine(look.fine?.[group]) / 100);
  return Math.round(base * scale);
}

export function alignFor(look: ComboLook, device: LookDevice): LookAlign {
  return device === "phone" && look.phone?.align ? look.phone.align : look.align;
}

// ---------------------------------------------------------------- colours

/** Any colour typed by staff read as #RRGGBB: "#abc", "abc", "#a1b2c3", "A1B2C3FF" or "rgb(1, 2, 3)". Null when it is not a colour. */
export function parseHex(input: string | null | undefined): string | null {
  const v = (input ?? "").trim();
  const rgb = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(v);
  if (rgb) {
    const parts = rgb.slice(1, 4).map(Number);
    if (parts.some((n) => n > 255)) return null;
    return `#${parts.map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  }
  const m = /^#?([0-9a-f]{3,8})$/i.exec(v);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split("").map((c) => c + c).join("");
  else if (h.length === 8) h = h.slice(0, 6);
  else if (h.length !== 6) return null;
  return `#${h.toUpperCase()}`;
}

function rgbOf(hex: string): [number, number, number] {
  const h = parseHex(hex) ?? "#000000";
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

/** Relative luminance (WCAG). */
export function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** The background colours words may sit on: one, or every stop of the gradient. */
export function backgroundStops(c: LookColors): string[] {
  return [c.bg, c.bg2, c.bg3].filter((x): x is string => !!x);
}

/**
 * Plain words when a colour would be hard to read on its backgrounds, else null. Big words (headline, price) need a
 * ratio of 3; small words 4.5 (the usual reading rules).
 */
export function contrastWarning(fg: string, backgrounds: readonly string[], big = false): string | null {
  if (backgrounds.length === 0) return null;
  const need = big ? 3 : 4.5;
  const worst = backgrounds.reduce((w, b) => (contrastRatio(fg, b) < contrastRatio(fg, w) ? b : w), backgrounds[0]);
  if (contrastRatio(fg, worst) >= need) return null;
  // On a light background darker words read better; on a dark one, lighter words (0.179 is where black and white tie).
  return luminance(worst) > 0.179
    ? "Hard to read on this background. Try a darker colour."
    : "Hard to read on this background. Try a lighter colour.";
}

/** "Auto": near black or near white, whichever reads better on every background stop. */
export function autoTextColor(backgrounds: readonly string[]): string {
  const dark = "#1A1A1A";
  const light = "#FFFFFF";
  const worst = (fg: string) => Math.min(...backgrounds.map((b) => contrastRatio(fg, b)));
  return worst(dark) >= worst(light) ? dark : light;
}

/** A colour with see-through, as an 8 digit hex. */
export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, "0");
  return `${parseHex(hex) ?? "#000000"}${a}`.toUpperCase();
}

export function backgroundCss(c: LookColors): string {
  const stops = backgroundStops(c);
  if (stops.length < 2) return c.bg;
  return `linear-gradient(${GRADIENT_CSS[c.gradientDir ?? "down-right"]}, ${stops.join(", ")})`;
}

/** Our own colours, offered first in every colour picker. */
export const BRAND_COLORS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: "Forest", hex: "#24483A" },
  { name: "Clay", hex: "#C2502F" },
  { name: "Cream", hex: "#F7F1E3" },
  { name: "Kraft", hex: "#B08550" },
  { name: "Ink", hex: "#1C1714" },
  { name: "Lime", hex: "#C6E86A" },
  { name: "White", hex: "#FFFFFF" },
  { name: "Sun", hex: "#F5D547" },
];

const RECENT_KEY = "mpk_combo_recent_colours";
export const RECENT_MAX = 8;

/** The last colours used, newest first, never twice. */
export function pushRecent(list: readonly string[], hex: string): string[] {
  const h = parseHex(hex);
  if (!h) return [...list];
  return [h, ...list.filter((x) => x !== h)].slice(0, RECENT_MAX);
}

export function readRecentColors(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.map((x) => parseHex(String(x))).filter((x): x is string => !!x).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function rememberRecentColor(hex: string): string[] {
  const next = pushRecent(readRecentColors(), hex);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* storage blocked */
  }
  return next;
}

// ---------------------------------------------------------------- quick styles

const SIZES_M: Record<SizeGroup, SizeStep> = { headline: "L", line: "M", badge: "M", price: "M", button: "M" };

function preset(p: PresetKey, rest: Omit<ComboLook, "preset" | "sizes" | "align" | "shade"> & Partial<Pick<ComboLook, "sizes" | "align" | "shade">>): ComboLook {
  return { preset: p, sizes: SIZES_M, align: "left", shade: "light", ...rest };
}

export const PRESETS: Record<PresetKey, ComboLook> = {
  BOLD: preset("BOLD", {
    fonts: { headline: "fraunces", body: "karla" }, headlineWeight: "black", headlineCaps: false,
    colors: { bg: "#B04A2C", bg2: "#8E3722", gradientDir: "down-right", headline: "#FFFFFF", body: "#FFFFFF", accent: "#F5D547", button: "#FFFFFF", buttonText: "#8E3722" },
  }),
  FRESH: preset("FRESH", {
    fonts: { headline: "fraunces", body: "karla" }, headlineWeight: "black", headlineCaps: false,
    colors: { bg: "#2A5A43", bg2: "#1D4433", gradientDir: "down-right", headline: "#F7F1E3", body: "#F7F1E3", accent: "#C6E86A", button: "#C6E86A", buttonText: "#1D4433" },
  }),
  WARM: preset("WARM", {
    fonts: { headline: "fraunces", body: "karla" }, headlineWeight: "black", headlineCaps: false,
    colors: { bg: "#F3E6CF", bg2: "#E2C597", gradientDir: "down-right", headline: "#2E2015", body: "#45321F", accent: "#A8432A", button: "#24483A", buttonText: "#F7F1E3" },
  }),
  DARK: preset("DARK", {
    fonts: { headline: "fraunces", body: "karla" }, headlineWeight: "black", headlineCaps: false,
    colors: { bg: "#2E2722", bg2: "#1C1714", gradientDir: "down-right", headline: "#F7F1E3", body: "#E4DCCD", accent: "#E7783F", button: "#E7783F", buttonText: "#1C1714" },
  }),
  SUNRISE: preset("SUNRISE", {
    fonts: { headline: "poppins", body: "poppins" }, headlineWeight: "black", headlineCaps: false, align: "center",
    colors: { bg: "#E85A3A", bg2: "#D93368", bg3: "#6B3FD0", gradientDir: "down-right", headline: "#FFFFFF", body: "#FFFFFF", accent: "#FFE066", button: "#FFFFFF", buttonText: "#B3264F" },
  }),
  LIME: preset("LIME", {
    fonts: { headline: "baloo", body: "karla" }, headlineWeight: "black", headlineCaps: false,
    colors: { bg: "#E4F9B0", bg2: "#B5E655", gradientDir: "down", headline: "#1A2E05", body: "#2C4A0B", accent: "#15703A", button: "#1A2E05", buttonText: "#E4F9B0" },
  }),
  NIGHT: preset("NIGHT", {
    fonts: { headline: "bebas", body: "karla" }, headlineWeight: "regular", headlineCaps: true, shade: "strong",
    sizes: { ...SIZES_M, headline: "XL" },
    colors: { bg: "#0F172A", bg2: "#312E81", gradientDir: "down", headline: "#FDE047", body: "#E2E8F0", accent: "#F472B6", button: "#FDE047", buttonText: "#0F172A" },
  }),
  CLEAN: preset("CLEAN", {
    fonts: { headline: "playfair", body: "karla" }, headlineWeight: "bold", headlineCaps: false, shade: "none",
    colors: { bg: "#FFFFFF", headline: "#111827", body: "#4B5563", accent: "#C62828", button: "#111827", buttonText: "#FFFFFF" },
  }),
};

export const PRESET_KEYS = Object.keys(PRESETS) as PresetKey[];
export const PRESET_LABEL: Record<PresetKey, string> = {
  BOLD: "Bold clay", FRESH: "Fresh green", WARM: "Warm kraft", DARK: "Dark ink",
  SUNRISE: "Sunrise gradient", LIME: "Fresh lime", NIGHT: "Night market", CLEAN: "Clean white",
};

/** The old bannerStyle the store knows (BOLD, FRESH, WARM, DARK) closest to a quick style. */
export const LEGACY_STYLE: Record<PresetKey, "BOLD" | "FRESH" | "WARM" | "DARK"> = {
  BOLD: "BOLD", FRESH: "FRESH", WARM: "WARM", DARK: "DARK", SUNRISE: "BOLD", LIME: "FRESH", NIGHT: "DARK", CLEAN: "WARM",
};

export const DEFAULT_LOOK: ComboLook = PRESETS.BOLD;

export function presetLook(key: PresetKey): ComboLook {
  return structuredCloneLook(PRESETS[key]);
}

function structuredCloneLook(l: ComboLook): ComboLook {
  return JSON.parse(JSON.stringify(l)) as ComboLook;
}

function presetKeyOf(v: unknown): PresetKey | null {
  const s = typeof v === "string" ? v.trim().toUpperCase() : "";
  return (PRESET_KEYS as string[]).includes(s) ? (s as PresetKey) : null;
}

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  (typeof v === "string" && (allowed as readonly string[]).includes(v) ? v : fallback) as T;

/** Reads whatever the store sent (an object, a JSON text, or nothing) over a base look; anything unknown is ignored. */
export function readLook(raw: unknown, base: ComboLook): ComboLook {
  let v: unknown = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return structuredCloneLook(base);
    }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return structuredCloneLook(base);
  const o = v as Record<string, unknown>;
  const fonts = (o.fonts ?? {}) as Record<string, unknown>;
  const sizes = (o.sizes ?? {}) as Record<string, unknown>;
  const colors = (o.colors ?? {}) as Record<string, unknown>;
  const fine = (o.fine ?? {}) as Record<string, unknown>;
  const phone = (o.phone ?? null) as Record<string, unknown> | null;
  const col = (k: keyof LookColors, fb: string) => parseHex(typeof colors[k] === "string" ? (colors[k] as string) : null) ?? fb;
  const optCol = (k: "bg2" | "bg3") => parseHex(typeof colors[k] === "string" ? (colors[k] as string) : null) ?? undefined;

  const out: ComboLook = {
    fonts: { headline: pick(fonts.headline, FONT_KEYS, base.fonts.headline), body: pick(fonts.body, FONT_KEYS, base.fonts.body) },
    sizes: Object.fromEntries(SIZE_GROUPS.map((g) => [g, pick(sizes[g], SIZE_STEPS, base.sizes[g])])) as Record<SizeGroup, SizeStep>,
    headlineWeight: pick(o.headlineWeight, ["regular", "bold", "black"] as const, base.headlineWeight),
    headlineCaps: typeof o.headlineCaps === "boolean" ? o.headlineCaps : base.headlineCaps,
    colors: {
      bg: col("bg", base.colors.bg),
      headline: col("headline", base.colors.headline),
      body: col("body", base.colors.body),
      accent: col("accent", base.colors.accent),
      button: col("button", base.colors.button),
      buttonText: col("buttonText", base.colors.buttonText),
    },
    align: pick(o.align, ["left", "center"] as const, base.align),
    shade: pick(o.shade, ["none", "light", "strong"] as const, base.shade),
  };
  const p = presetKeyOf(o.preset);
  if (p) out.preset = p;
  // A look sent without colours keeps the base's gradient; one that names colours says itself whether it has one.
  const bg2 = "colors" in o ? optCol("bg2") : base.colors.bg2;
  const bg3 = "colors" in o ? optCol("bg3") : base.colors.bg3;
  if (bg2) {
    out.colors.bg2 = bg2;
    if (bg3) out.colors.bg3 = bg3;
    out.colors.gradientDir = pick(colors.gradientDir, GRADIENT_DIRS, base.colors.gradientDir ?? "down-right");
  }
  const fineOut: Partial<Record<SizeGroup, number>> = {};
  for (const g of SIZE_GROUPS) if (fine[g] != null && clampFine(fine[g] as number) !== 100) fineOut[g] = clampFine(fine[g] as number);
  if (Object.keys(fineOut).length) out.fine = fineOut;
  if (phone && typeof phone === "object") {
    const ph: NonNullable<ComboLook["phone"]> = {};
    if (typeof phone.headlineSize === "string" && (SIZE_STEPS as readonly string[]).includes(phone.headlineSize)) ph.headlineSize = phone.headlineSize as SizeStep;
    if (phone.align === "left" || phone.align === "center") ph.align = phone.align;
    if (Object.keys(ph).length) out.phone = ph;
  }
  return out;
}

/** The final look of a combo: its bannerLook (over its quick style) or, when missing, the old bannerStyle preset. */
export function resolveLook(c: { bannerLook?: unknown; bannerStyle?: string | null }): ComboLook {
  const legacy = presetKeyOf(c.bannerStyle) ?? "BOLD";
  const raw = c.bannerLook;
  if (raw == null || raw === "") return presetLook(legacy);
  let presetFromLook: PresetKey | null = null;
  try {
    const obj = typeof raw === "string" ? JSON.parse(raw) : raw;
    presetFromLook = presetKeyOf((obj as Record<string, unknown> | null)?.preset);
  } catch {
    /* read below falls back */
  }
  return readLook(raw, PRESETS[presetFromLook ?? legacy]);
}

/** True when the look differs from the quick style it started from (then the editor shows "Custom"). */
export function isCustom(look: ComboLook): boolean {
  if (!look.preset) return true;
  const strip = (l: ComboLook) => stableJson({ ...l, preset: undefined, phone: undefined, fine: l.fine && Object.keys(l.fine).length ? l.fine : undefined });
  return strip(readLook(look, PRESETS[look.preset])) !== strip(PRESETS[look.preset]);
}

/** JSON with keys in a fixed order and empty values left out, so two equal looks always give the same text. */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

// ---------------------------------------------------------------- words

export const BUTTON_TEXT_MAX = 24;
export const DEFAULT_BUTTON_TEXT = "Get this combo";

export function buttonTextOf(c: { buttonText?: string | null }): string {
  const t = (c.buttonText ?? "").trim();
  return t ? t.slice(0, BUTTON_TEXT_MAX) : DEFAULT_BUTTON_TEXT;
}

// ---------------------------------------------------------------- drawing

/** Inline styles for the parts of a banner, worked out from its look. */
export interface LookParts {
  root: { background: string; color: string };
  sub: { color: string };
  chip: { background: string; color: string; boxShadow: string };
  panel: { background: string };
  strike: { color: string };
  badge: { background: string; color: string };
  price: { color: string };
  button: { background: string; color: string };
  /** The colour a picture fades into above the words. */
  fadeTo: string;
}

export function lookParts(look: ComboLook): LookParts {
  const c = look.colors;
  const light = luminance(c.bg) > 0.45;
  return {
    root: { background: backgroundCss(c), color: c.headline },
    sub: { color: c.body },
    chip: { background: withAlpha(c.body, 0.14), color: c.body, boxShadow: `inset 0 0 0 1px ${withAlpha(c.body, 0.3)}` },
    panel: { background: light ? withAlpha("#FFFFFF", 0.5) : withAlpha("#000000", 0.16) },
    strike: { color: withAlpha(c.body, 0.75) },
    badge: { background: c.accent, color: autoTextColor([c.accent]) },
    price: { color: c.accent },
    button: { background: c.button, color: c.buttonText },
    fadeTo: c.bg,
  };
}
