import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ComboBanner } from "@/components/combos/ComboBanner";
import { ComboInsideList } from "@/components/combos/ComboInsideList";
import { adminComboApi } from "@/services/adminComboApi";
import { adminResources } from "@/services/adminResources";
import { fmtKes, fmtPercent, noDiscountText, type ComboCard, type ComboItemPreview, type ComboPriceResult } from "@/lib/combos";
import { lookParts } from "@/lib/comboLook";
import type { ComboDraft } from "@/lib/comboDraftPreview";
import type { DraftView } from "@/lib/comboTestView";

const PHONE_WIDTH = 390;

/**
 * Draws its children at their own width and shrinks them (never grows them) until they fit the box this sits in, both
 * across and down, so the whole thing shows without scrolling. Only a picture: nothing in it can be pressed.
 */
function FitBox({ width, children }: { width: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 1, w: width, h: 0 });
  useEffect(() => {
    const b = box.current;
    const n = inner.current;
    if (!b || !n) return;
    const measure = () => {
      const h = n.offsetHeight;
      const s = Math.min(1, b.clientWidth / width, h > 0 && b.clientHeight > 0 ? b.clientHeight / h : 1);
      const scale = Number.isFinite(s) && s > 0 ? Math.max(0.3, s) : 1;
      setSize({ scale, w: width * scale, h: h * scale });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(b);
    ro.observe(n);
    return () => ro.disconnect();
  }, [width]);
  return (
    <div ref={box} className="flex h-full w-full items-start justify-center overflow-auto p-2">
      <div style={{ width: size.w, height: size.h || undefined, flex: "none" }}>
        <div ref={inner} aria-hidden="true" style={{ width, transform: `scale(${size.scale})`, transformOrigin: "top left", pointerEvents: "none", userSelect: "none" }}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** What the price check says about the draft (saved combos only), worked out a moment after the last change. */
export function useDraftPrice(d: ComboDraft): { result: ComboPriceResult | null; note: string | null } {
  const [result, setResult] = useState<ComboPriceResult | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const key = useMemo(
    () => JSON.stringify([d.comboId, d.percentOff, d.neverIds, d.lines.map((l) => [l.comboItemId, l.productId, l.packQuantity, l.quantity])]),
    [d.comboId, d.percentOff, d.neverIds, d.lines],
  );
  useEffect(() => {
    if (!d.comboId) { setResult(null); setNote("Prices show once the combo is saved."); return; }
    if (d.lines.length === 0) { setResult(null); setNote("Add products to see the price."); return; }
    let cancelled = false;
    const lines = d.lines.map((l) => ({ comboItemId: l.comboItemId, productId: l.productId, packQuantity: l.packQuantity, quantity: l.quantity }));
    const t = setTimeout(() => {
      adminComboApi.tryIt(d.comboId as string, {
        rules: { mode: "FIXED", percentOff: d.percentOff, keepLevel: null, steps: null, neverDiscountedThis: d.neverIds },
        lines, startingLines: lines,
      }).then((r) => { if (!cancelled) { setResult(r.result); setNote(null); } })
        .catch(() => { if (!cancelled) { setResult(null); setNote("The price could not be worked out."); } });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { result, note };
}


const imageCache = new Map<string, string | null>();

/** Photos of the draft's products, fetched once each (the editor's form only holds names). */
export function useProductImages(ids: string[]): Record<string, string | null> {
  const [, bump] = useState(0);
  const key = ids.join(",");
  useEffect(() => {
    let alive = true;
    const missing = [...new Set(ids)].filter((id) => !imageCache.has(id));
    if (missing.length === 0) return;
    Promise.all(missing.map((id) => adminResources.products.get(id)
      .then((p) => { imageCache.set(id, p.primaryImageUrl ?? p.imageUrls?.[0] ?? null); })
      .catch(() => { imageCache.set(id, null); })))
      .then(() => { if (alive) bump((n) => n + 1); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return Object.fromEntries(ids.map((id) => [id, imageCache.get(id) ?? null]));
}

/** The draft's card and items with photos, per-product prices and the combo's total filled in where known. */
function useEnriched(draft: ComboDraft, result: ComboPriceResult | null): { card: ComboCard; items: ComboItemPreview[] } {
  const images = useProductImages(draft.lines.map((l) => l.productId));
  const items = draft.items.map((it, i) => {
    const line = draft.lines[i];
    const r = result?.lines[i];
    return {
      ...it,
      productId: line?.productId ?? it.productId,
      imageUrl: line ? images[line.productId] : it.imageUrl,
      unitPrice: r ? r.unitPrice : it.unitPrice,
      lineTotal: r ? r.lineTotal : it.lineTotal,
    };
  });
  const card = result
    ? { ...draft.card, price: result.totalToPay, saving: result.saving, percent: result.percent, startingNormalTotal: result.normalTotal }
    : draft.card;
  return { card, items };
}

/** The combo's own customer page, drawn from the draft in a phone frame. */
function PhonePage({ draft, card, items, result, note }: { draft: ComboDraft; card: ComboCard; items: ComboItemPreview[]; result: ComboPriceResult | null; note: string | null }) {
  const parts = lookParts(draft.look);
  return (
    <div data-testid="draft-phone-page" className="h-full">
      <FitBox width={PHONE_WIDTH + 24}>
        <div style={{ width: PHONE_WIDTH + 24, padding: 12, borderRadius: 44, background: "#15171a", boxShadow: "0 18px 40px -14px rgba(0,0,0,.45), inset 0 0 0 2px #3a3d42" }}>
          <div style={{ borderRadius: 32, overflow: "hidden", background: "#faf7f0" }}>
            <div style={{ padding: 20, background: "#faf7f0", color: "#17241c", display: "grid", gap: 14 }}>
              <p style={{ fontSize: 13, color: "#2f6f4e" }}>← All deals</p>
              <ComboBanner card={card} items={items} variant="header" look={draft.look} device="phone" />
              {draft.description && <p style={{ fontSize: 14, color: "#5b6259" }}>{draft.description}</p>}
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 18 }}>Your combo</h2>
              {draft.items.length === 0 ? (
                <p style={{ fontSize: 13, color: "#5b6259" }}>No products yet.</p>
              ) : (
                <div style={{ borderRadius: 16, overflow: "hidden", ...parts.root }}>
                  <div style={{ padding: 4 }}><ComboInsideList items={draft.items} parts={parts} defaultOpen /></div>
                </div>
              )}
              <div style={{ border: "1px solid #cfe0d5", borderRadius: 16, background: "white", padding: 16 }}>
                {result ? (
                  <dl style={{ display: "grid", gap: 6, fontSize: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Normal total</dt><dd style={{ textDecoration: "line-through" }}>{fmtKes(result.normalTotal)}</dd></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Offer</dt><dd>{fmtPercent(result.percent)} off</dd></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><dt>You save</dt><dd style={{ fontWeight: 600 }}>{fmtKes(result.saving)}</dd></div>
                    <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid #e6e0d4", paddingTop: 8, fontSize: 18 }}><dt>Total</dt><dd>{fmtKes(result.totalToPay)}</dd></div>
                    {result.lines.filter((l) => l.noDiscountReason).map((l) => (
                      <div key={`${l.comboItemId ?? ""}${l.productId}`} style={{ fontSize: 12, color: "#5b6259" }}>
                        {draft.lines.find((x) => x.productId === l.productId)?.name ?? "A line"}: no discount, {noDiscountText(l.noDiscountReason)}
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p style={{ fontSize: 13, color: "#5b6259" }}>{note}</p>
                )}
                <div style={{ marginTop: 14, borderRadius: 999, background: "#1f6b45", color: "white", textAlign: "center", padding: "12px 0", fontSize: 14, fontWeight: 600 }}>Add to cart</div>
              </div>
            </div>
          </div>
        </div>
      </FitBox>
    </div>
  );
}

/** The combo's card as the shop list shows it, whole in the pane. */
function CardView({ draft, card, items }: { draft: ComboDraft; card: ComboCard; items: ComboItemPreview[] }) {
  return (
    <div data-testid="draft-card" className="h-full">
      <FitBox width={PHONE_WIDTH}>
        <div style={{ width: PHONE_WIDTH, padding: 12, background: "#faf7f0", borderRadius: 14 }}>
          <ComboBanner card={card} items={items} variant="preview" look={draft.look} device="phone" />
        </div>
      </FitBox>
    </div>
  );
}

/** The buttons for the customer pane's toolbar while a combo is open: switch the view, or open the real test shop. */
export function DraftToolbar({ view, onView, onRealShop }: { view: DraftView; onView: (v: DraftView) => void; onRealShop: () => void }) {
  const btn = (on: boolean) => `rounded-[4px] border px-2 py-0.5 text-[12px] ${on ? "bg-[#1f6b45] text-white" : "bg-white"}`;
  const tip = "Live preview of this combo, as you type. Nothing is saved until you press Save.";
  return (
    <>
      <div role="group" aria-label="Preview view" className="flex gap-1">
        <button type="button" title={tip} aria-pressed={view === "card"} className={btn(view === "card")} onClick={() => onView("card")}>Show the card</button>
        <button type="button" title={tip} aria-pressed={view === "phone"} className={btn(view === "phone")} onClick={() => onView("phone")}>Show the phone page</button>
      </div>
      <button type="button" className="rounded-[4px] border bg-white px-2 py-0.5 text-[12px]" onClick={onRealShop}>Open the real test shop</button>
    </>
  );
}

/** The left pane while a combo is open on the staff side: the draft, drawn live and whole, as the card or as its own phone page. */
export function ComboDraftPreview({ draft, view }: { draft: ComboDraft; view: DraftView }) {
  const { result, note } = useDraftPrice(draft);
  const { card, items } = useEnriched(draft, result);
  return (
    <div className="min-h-0 flex-1 overflow-hidden bg-[#ece6da]" data-testid="draft-preview">
      {view === "card" ? <CardView draft={draft} card={card} items={items} /> : <PhonePage draft={draft} card={card} items={items} result={result} note={note} />}
    </div>
  );
}
