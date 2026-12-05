import { useEffect, useMemo, useState } from "react";
import { ComboBanner } from "@/components/combos/ComboBanner";
import { ComboInsideList } from "@/components/combos/ComboInsideList";
import { BannerLivePreview, Scaled } from "@/components/admin/combos/BannerLivePreview";
import { adminComboApi } from "@/services/adminComboApi";
import { fmtKes, fmtPercent, noDiscountText, type ComboPriceResult } from "@/lib/combos";
import { lookParts } from "@/lib/comboLook";
import type { ComboDraft } from "@/lib/comboDraftPreview";
import type { DraftView } from "@/lib/comboTestView";

const PHONE_WIDTH = 390;

/** What the price check says about the draft (saved combos only), worked out a moment after the last change. */
function useDraftPrice(d: ComboDraft): { result: ComboPriceResult | null; note: string | null } {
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

/** The combo's own customer page, drawn from the draft in a phone frame. Only a picture: nothing in it can be pressed. */
function PhonePage({ draft }: { draft: ComboDraft }) {
  const { result, note } = useDraftPrice(draft);
  const parts = lookParts(draft.look);
  const card = result
    ? { ...draft.card, price: result.totalToPay, saving: result.saving, percent: result.percent, startingNormalTotal: result.normalTotal }
    : draft.card;
  return (
    <div className="flex justify-center" data-testid="draft-phone-page">
      <div style={{ width: "100%", maxWidth: PHONE_WIDTH + 24, padding: 12, borderRadius: 44, background: "#15171a", boxShadow: "0 18px 40px -14px rgba(0,0,0,.45), inset 0 0 0 2px #3a3d42" }}>
        <div style={{ borderRadius: 32, overflow: "hidden", background: "#faf7f0" }}>
          <Scaled width={PHONE_WIDTH}>
            <div style={{ padding: 20, background: "#faf7f0", color: "#17241c", display: "grid", gap: 14 }}>
              <p style={{ fontSize: 13, color: "#2f6f4e" }}>← All deals</p>
              <ComboBanner card={card} items={draft.items} variant="header" look={draft.look} device="phone" />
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
          </Scaled>
        </div>
      </div>
    </div>
  );
}

/** The left pane while a combo is open on the staff side: the draft, drawn live, as the card or as its own phone page. */
export function ComboDraftPreview({ draft, view, onView, onRealShop }: {
  draft: ComboDraft; view: DraftView; onView: (v: DraftView) => void; onRealShop: () => void;
}) {
  const btn = (on: boolean) => `rounded-[4px] border px-2 py-1 text-[13px] ${on ? "bg-[#1f6b45] text-white" : "bg-white"}`;
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="draft-preview">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#e6e0d4] bg-white p-2">
        <div role="group" aria-label="Preview view" className="flex gap-1">
          <button type="button" aria-pressed={view === "card"} className={btn(view === "card")} onClick={() => onView("card")}>Show the card</button>
          <button type="button" aria-pressed={view === "phone"} className={btn(view === "phone")} onClick={() => onView("phone")}>Show the phone page</button>
        </div>
        <button type="button" className="ml-auto rounded-[4px] border bg-white px-2 py-1 text-[13px]" onClick={onRealShop}>Open the real test shop</button>
      </div>
      <p className="border-b border-[#e6e0d4] bg-[#fbf9f4] px-2 py-1 text-[12.5px] text-[#5b6259]">
        Live preview of this combo, as you type. Nothing is saved until you press Save.
      </p>
      <div className="min-h-0 flex-1 overflow-auto bg-[#ece6da] p-3">
        {view === "card"
          ? <BannerLivePreview card={draft.card} items={draft.items} look={draft.look} />
          : <PhonePage draft={draft} />}
      </div>
    </div>
  );
}
