import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ComboBanner } from "@/components/combos/ComboBanner";
import { ComboListCard } from "@/components/combos/ComboListCard";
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
      <div ref={inner} aria-hidden="true" inert style={{ width, transform: `scale(${scale})`, transformOrigin: "top left", pointerEvents: "none", userSelect: "none" }}>
        {children}
      </div>
    </div>
  );
}

/** A grey stand-in for another combo beside this one, so staff see the column width customers see. */
function DimCard() {
  return (
    <div data-testid="preview-other-card" style={{ opacity: 0.35, filter: "grayscale(0.7)", background: "white", borderRadius: 24, border: "1px solid #d8e4db", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      <div style={{ aspectRatio: "4 / 3", background: "linear-gradient(135deg,#efe9dc,#e2d9c6)" }} />
      <div style={{ padding: 16, display: "grid", gap: 8 }}>
        <div style={{ height: 12, width: "45%", borderRadius: 6, background: "#d9d1c0" }} />
        <div style={{ height: 18, width: "80%", borderRadius: 6, background: "#cfc5b0" }} />
        <div style={{ height: 12, width: "60%", borderRadius: 6, background: "#e4ddcf" }} />
        <div style={{ height: 38, borderRadius: 999, background: "#cfc5b0", marginTop: 8 }} />
      </div>
    </div>
  );
}

export const DESKTOP_SCROLLBAR_PX = 15;

export type PreviewPage = "list" | "deals" | "page";
const PAGE_LABEL: Record<PreviewPage, string> = { list: "Combos page", deals: "Deals page", page: "Combo page" };

/** The shop's page sizes at each preview width, as its Tailwind classes give them (max-w-7xl / max-w-6xl, px-5 then lg:px-8, sm:/lg: columns). */
export function pageBox(device: PreviewDevice, page: PreviewPage): { width: number; pad: number; cols: number; top: number } {
  // A desktop browser keeps about 15 px for its scrollbar; phones and tablets draw theirs over the page.
  const width = PREVIEW_WIDTH[device] - (device === "desktop" ? DESKTOP_SCROLLBAR_PX : 0);
  const pad = device === "desktop" ? 32 : 20;
  const max = page === "page" ? 1152 : 1280;
  const cols = device === "phone" ? 1 : device === "tablet" ? 2 : 3;
  return { width: Math.min(width, max), pad, cols, top: device === "phone" ? 32 : 48 };
}

/**
 * The combo as customers see it, drawn live from the draft with the shop's own components at the shop's own widths:
 * its card on the Combos page, its banner on the Deals page, or the top of its own page. Phone, tablet or desktop,
 * shrunk to fit the panel.
 */
export function BannerLivePreview({ card: rawCard, items: rawItems, look, draft }: { card: ComboCard; items: ComboItemPreview[]; look: ComboLook; draft?: ComboDraft }) {
  const noDraft = useMemo(() => ({ comboId: null, lines: [], percentOff: 0, neverIds: [] }) as unknown as ComboDraft, []);
  const { result } = useDraftPrice(draft ?? noDraft);
  const images = useProductImages(rawItems.map((i) => i.productId).filter((x): x is string => !!x));
  const items = rawItems.map((i, n) => ({
    ...i, imageUrl: i.imageUrl ?? (i.productId ? images[i.productId] : null),
    unitPrice: result?.lines[n]?.unitPrice ?? i.unitPrice, lineTotal: result?.lines[n]?.lineTotal ?? i.lineTotal,
  }));
  const priced = result ? { ...rawCard, price: result.totalToPay, saving: result.saving, percent: result.percent, startingNormalTotal: result.normalTotal } : rawCard;
  const card: ComboCard = { ...priced, itemsPreview: items };
  const [device, setDevice] = useState<PreviewDevice>("phone");
  const [page, setPage] = useState<PreviewPage>("list");
  const box = pageBox(device, page);
  const width = PREVIEW_WIDTH[device];
  const small = { padding: "4px 10px", fontSize: 11.5, minHeight: 0 };
  return (
    <div style={{ display: "grid", gap: 8 }} data-testid="banner-live-preview" data-page={page} data-device={device}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <p className="admin-label" style={{ margin: 0 }}>Live preview, as customers see it</p>
        <div role="group" aria-label="Preview size" style={{ display: "flex", gap: 4 }}>
          {(Object.keys(PREVIEW_WIDTH) as PreviewDevice[]).map((d) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)}
              className={`admin-btn ${device === d ? "admin-btn-primary" : "admin-btn-ghost"}`} style={small}>
              {PREVIEW_LABEL[d]}
            </button>
          ))}
        </div>
      </div>
      <div role="group" aria-label="Preview page" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        {(Object.keys(PAGE_LABEL) as PreviewPage[]).map((p) => (
          <button key={p} type="button" aria-pressed={page === p} onClick={() => setPage(p)}
            className={`admin-btn ${page === p ? "admin-btn-primary" : "admin-btn-ghost"}`} style={small}>
            {PAGE_LABEL[p]}
          </button>
        ))}
      </div>
      <div style={{ borderRadius: 14, border: "1px solid var(--admin-border)", overflow: "hidden", background: "hsl(var(--background, 40 33% 97%))" }}>
        <Scaled width={width}>
          <div className="bg-background text-foreground" style={{ width, padding: `${box.top}px 0` }}>
            <div style={{ maxWidth: box.width, margin: "0 auto", padding: `0 ${box.pad}px` }}>
              {page === "list" && (
                <div data-testid="preview-list" style={{ display: "grid", gridTemplateColumns: `repeat(${box.cols}, minmax(0,1fr))`, gap: 20 }}>
                  <ComboListCard card={card} />
                  {Array.from({ length: box.cols - 1 }).map((_, i) => <DimCard key={i} />)}
                </div>
              )}
              {page === "deals" && (
                <div data-testid="preview-deals">
                  <p className="font-display font-semibold" style={{ fontSize: device === "phone" ? 24 : 30, marginBottom: 16 }}>Combo deals</p>
                  <ComboBanner card={card} items={items} variant="preview" look={look} />
                </div>
              )}
              {page === "page" && (
                <div data-testid="preview-page">
                  <p className="text-sm text-accent-ink">← All deals</p>
                  <div style={{ marginTop: 12 }}><ComboBanner card={card} items={items} variant="header" look={look} /></div>
                </div>
              )}
            </div>
          </div>
        </Scaled>
      </div>
    </div>
  );
}
