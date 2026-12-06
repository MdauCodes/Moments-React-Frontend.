import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ComboBanner } from "@/components/combos/ComboBanner";
import type { ComboCard, ComboItemPreview } from "@/lib/combos";
import { useDraftPrice, useProductImages } from "@/components/admin/combos/ComboDraftPreview";
import type { ComboLook } from "@/lib/comboLook";
import type { ComboDraft } from "@/lib/comboDraftPreview";

export type PreviewDevice = "phone" | "tablet" | "desktop";
export const PREVIEW_WIDTH: Record<PreviewDevice, number> = { phone: 390, tablet: 768, desktop: 1280 };
const PREVIEW_LABEL: Record<PreviewDevice, string> = { phone: "Phone", tablet: "Tablet", desktop: "Desktop" };

/** How much a page drawn `width` px wide is shrunk to fit `box` px (never grown). */
export function fitScale(width: number, box: number): number {
  if (!(width > 0) || !(box > 0)) return 1;
  return Math.min(1, box / width);
}

/** Draws a page `width` px wide and shrinks it to the width the panel has; the height follows. Only a picture: nothing in it can be pressed. */
export function Scaled({ width, children }: { width: number; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>(undefined);
  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const measure = () => {
      const s = fitScale(width, o.clientWidth);
      setScale(s);
      setHeight(i.offsetHeight * s);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={outer} style={{ width: "100%", overflow: "hidden", height }}>
      <div ref={inner} aria-hidden="true" style={{ width, transform: `scale(${scale})`, transformOrigin: "top left", pointerEvents: "none", userSelect: "none" }}>
        {children}
      </div>
    </div>
  );
}

function DimCard() {
  return (
    <div style={{ opacity: 0.42, filter: "grayscale(0.6)", background: "white", borderRadius: 18, border: "1px solid #e6e0d4", overflow: "hidden" }}>
      <div style={{ aspectRatio: "1 / 1", background: "linear-gradient(135deg,#efe9dc,#e2d9c6)" }} />
      <div style={{ padding: 12, display: "grid", gap: 6 }}>
        <div style={{ height: 11, width: "80%", borderRadius: 6, background: "#d9d1c0" }} />
        <div style={{ height: 11, width: "50%", borderRadius: 6, background: "#e4ddcf" }} />
        <div style={{ height: 16, width: "40%", borderRadius: 6, background: "#cfc5b0", marginTop: 4 }} />
      </div>
    </div>
  );
}

/**
 * The live banner in its place on the shop's Deals page: the real ComboBanner above two dimmed deal cards, drawn at a
 * phone, tablet or desktop width and shrunk to fit the panel.
 */
export function BannerLivePreview({ card: rawCard, items: rawItems, look, draft }: { card: ComboCard; items: ComboItemPreview[]; look: ComboLook; draft?: ComboDraft }) {
  const noDraft = useMemo(() => ({ comboId: null, lines: [], percentOff: 0, neverIds: [] }) as unknown as ComboDraft, []);
  const { result } = useDraftPrice(draft ?? noDraft);
  const images = useProductImages(rawItems.map((i) => i.productId).filter((x): x is string => !!x));
  const items = rawItems.map((i, n) => ({
    ...i, imageUrl: i.imageUrl ?? (i.productId ? images[i.productId] : null),
    unitPrice: result?.lines[n]?.unitPrice ?? i.unitPrice, lineTotal: result?.lines[n]?.lineTotal ?? i.lineTotal,
  }));
  const card = result ? { ...rawCard, price: result.totalToPay, saving: result.saving, percent: result.percent, startingNormalTotal: result.normalTotal } : rawCard;
  const [device, setDevice] = useState<PreviewDevice>("phone");
  const width = PREVIEW_WIDTH[device];
  const phone = device === "phone";
  const cols = phone ? 1 : device === "tablet" ? 2 : 3;
  return (
    <div style={{ display: "grid", gap: 8 }} data-testid="banner-live-preview">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <p className="admin-label" style={{ margin: 0 }}>Live preview, as on the Deals page</p>
        <div role="group" aria-label="Preview size" style={{ display: "flex", gap: 4 }}>
          {(Object.keys(PREVIEW_WIDTH) as PreviewDevice[]).map((d) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)}
              className={`admin-btn ${device === d ? "admin-btn-primary" : "admin-btn-ghost"}`} style={{ padding: "4px 10px", fontSize: 11.5, minHeight: 0 }}>
              {PREVIEW_LABEL[d]}
            </button>
          ))}
        </div>
      </div>
      <div style={{ borderRadius: 14, border: "1px solid var(--admin-border)", overflow: "hidden", background: "#faf7f0" }}>
        <Scaled width={width}>
          <div style={{ padding: phone ? 20 : 32, background: "#faf7f0", color: "#17241c" }}>
            <p style={{ fontFamily: "var(--font-display)", fontSize: phone ? 24 : 30, fontWeight: 600, marginBottom: 14 }}>Combo deals</p>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gap: 16, alignItems: "start" }}>
              <div style={phone ? { width: "88%" } : undefined}>
                <ComboBanner card={card} items={items} variant="preview" look={look} device={phone ? "phone" : "wide"} />
              </div>
            </div>
            <p style={{ fontFamily: "var(--font-display)", fontSize: phone ? 20 : 24, fontWeight: 600, margin: "22px 0 12px", opacity: 0.45 }}>Deals</p>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${phone ? 2 : 4}, minmax(0,1fr))`, gap: 12 }}>
              <DimCard />
              <DimCard />
            </div>
          </div>
        </Scaled>
      </div>
    </div>
  );
}
