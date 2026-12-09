// The combos test page: which pane is wide, and how a device is drawn at its true size inside a pane.

export type PaneId = "customer" | "staff";
/** "both": half each. "customer" or "staff": that pane takes the width, the other folds to a slim bar. */
export type PaneLayout = "both" | PaneId;

export const PANE_LABEL: Record<PaneId, string> = { customer: "Customer side", staff: "Staff side" };

export const otherPane = (p: PaneId): PaneId => (p === "customer" ? "staff" : "customer");

/** Widen a pane: it takes the whole width. */
export function widenPane(p: PaneId): PaneLayout {
  return p;
}

/** Hide a pane: it folds to its bar and the other pane takes the width. */
export function hidePane(p: PaneId): PaneLayout {
  return otherPane(p);
}

export function isFolded(layout: PaneLayout, p: PaneId): boolean {
  return layout !== "both" && layout !== p;
}

/**
 * Ctrl+1 widens the customer side, Ctrl+2 the staff side, Ctrl+0 puts them side by side. Alt with the same numbers
 * does the same, for browsers that keep Ctrl+number for their own tabs. Null for any other key.
 */
export function layoutForKey(e: { key: string; ctrlKey: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean }): PaneLayout | null {
  if (!(e.ctrlKey || e.metaKey || e.altKey) || e.shiftKey) return null;
  if (e.key === "1") return "customer";
  if (e.key === "2") return "staff";
  if (e.key === "0") return "both";
  return null;
}

const LAYOUT_KEY = "mpk_combos_test_layout";

export function readLayout(): PaneLayout {
  try {
    const v = window.localStorage.getItem(LAYOUT_KEY);
    return v === "customer" || v === "staff" || v === "both" ? v : "both";
  } catch {
    return "both";
  }
}

export function saveLayout(l: PaneLayout): void {
  try {
    window.localStorage.setItem(LAYOUT_KEY, l);
  } catch {
    /* storage blocked */
  }
}

// ---------------------------------------------------------------- devices

export type DeviceId = "iphone17promax" | "iphone17" | "android" | "ipad" | "ipadLand" | "laptop" | "fit";
export type DeviceKind = "phone" | "tablet" | "laptop" | "fit";

export interface Device {
  id: DeviceId;
  label: string;
  /** CSS pixels, upright. Fit width has none: it takes the pane's size. */
  width: number;
  height: number;
  kind: DeviceKind;
}

export const DEVICES: readonly Device[] = [
  { id: "iphone17promax", label: "iPhone 17 Pro Max", width: 440, height: 956, kind: "phone" },
  { id: "iphone17", label: "iPhone 17", width: 402, height: 874, kind: "phone" },
  { id: "android", label: "Small Android", width: 360, height: 800, kind: "phone" },
  { id: "ipad", label: "iPad 11 portrait", width: 834, height: 1194, kind: "tablet" },
  { id: "ipadLand", label: "iPad 11 landscape", width: 1194, height: 834, kind: "tablet" },
  { id: "laptop", label: "Laptop", width: 1280, height: 800, kind: "laptop" },
  { id: "fit", label: "Fit width", width: 0, height: 0, kind: "fit" },
];

export const deviceById = (id: string | null | undefined): Device => DEVICES.find((d) => d.id === id) ?? DEVICES[0];

export const canRotate = (d: Device): boolean => d.kind === "phone" || d.kind === "tablet";

export type Zoom = "fit" | 50 | 75 | 100;
export const ZOOMS: readonly Zoom[] = ["fit", 50, 75, 100];

/** The frame drawn around a device (each side), in device pixels. */
export function bezelFor(kind: DeviceKind): number {
  return kind === "phone" ? 12 : kind === "tablet" ? 16 : kind === "laptop" ? 10 : 0;
}

export interface DeviceView {
  /** The page's size inside the device, after turning it. */
  width: number;
  height: number;
  /** How much the device (frame included) is shrunk or grown to show it. */
  scale: number;
  /** Size of the drawn device on screen, frame included. */
  outerWidth: number;
  outerHeight: number;
  /** "440 x 956, 82%". */
  caption: string;
}

/**
 * The device drawn at its true size, turned if asked, then scaled: Fit shrinks it until the whole device and its frame
 * fit the box (never larger than 100%, never cut off); 50, 75 and 100 are fixed (the box scrolls). Fit width takes
 * the box itself at 100%.
 */
export function deviceView(d: Device, rotated: boolean, zoom: Zoom, box: { width: number; height: number }): DeviceView {
  if (d.kind === "fit") {
    const w = Math.max(0, Math.floor(box.width));
    const h = Math.max(0, Math.floor(box.height));
    return { width: w, height: h, scale: 1, outerWidth: w, outerHeight: h, caption: `${w} x ${h}, 100%` };
  }
  const turn = rotated && canRotate(d);
  const width = turn ? d.height : d.width;
  const height = turn ? d.width : d.height;
  const bezel = bezelFor(d.kind);
  const fullW = width + bezel * 2;
  const fullH = height + bezel * 2;
  let scale: number;
  if (zoom === "fit") {
    const s = Math.min(box.width / fullW, box.height / fullH, 1);
    scale = Number.isFinite(s) && s > 0 ? s : 1;
  } else scale = zoom / 100;
  return {
    width, height, scale,
    outerWidth: Math.round(fullW * scale),
    outerHeight: Math.round(fullH * scale),
    caption: `${width} x ${height}, ${Math.round(scale * 100)}%`,
  };
}

const DEVICE_KEY = "mpk_combos_test_device";

export interface DeviceChoice { device: DeviceId; rotated: boolean; zoom: Zoom }

export function readDeviceChoice(): DeviceChoice {
  try {
    const v = JSON.parse(window.localStorage.getItem(DEVICE_KEY) ?? "{}") as Partial<DeviceChoice>;
    return {
      device: deviceById(v.device).id,
      rotated: v.rotated === true,
      zoom: (ZOOMS as readonly unknown[]).includes(v.zoom) ? (v.zoom as Zoom) : "fit",
    };
  } catch {
    return { device: "iphone17promax", rotated: false, zoom: "fit" };
  }
}

export function saveDeviceChoice(c: DeviceChoice): void {
  try {
    window.localStorage.setItem(DEVICE_KEY, JSON.stringify(c));
  } catch {
    /* storage blocked */
  }
}

// ---------------------------------------------------------------- the left pane: live preview or the real shop

/** "card": the combo's banner as in the shop list. "phone": the combo's own page in a phone. */
export type DraftView = "card" | "phone";
const DRAFT_VIEW_KEY = "mpk_combos_test_draft_view";

export function readDraftView(): DraftView {
  try {
    return window.localStorage.getItem(DRAFT_VIEW_KEY) === "phone" ? "phone" : "card";
  } catch {
    return "card";
  }
}

export function saveDraftView(v: DraftView): void {
  try {
    window.localStorage.setItem(DRAFT_VIEW_KEY, v);
  } catch {
    /* storage blocked */
  }
}

/** Something to preview: a name or at least one product. */
export function hasSomethingToShow(d: { card: { name: string }; items: readonly unknown[] } | null): boolean {
  return !!d && (d.card.name.trim() !== "" || d.items.length > 0);
}

/**
 * The layout actually drawn. Only the default "both" folds by itself (the customer side folds while there is nothing
 * to preview, unless the person opened it); a layout picked by hand is never changed.
 */
export function effectiveLayout(layout: PaneLayout, hasPreview: boolean, openedByHand: boolean): PaneLayout {
  return layout === "both" && !hasPreview && !openedByHand ? "staff" : layout;
}
