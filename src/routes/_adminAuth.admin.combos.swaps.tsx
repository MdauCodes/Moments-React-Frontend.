import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { adminComboApi, type ComboSwaps, type SlotSwaps, type SwapOption } from "@/services/adminComboApi";
import { ProductPicker } from "@/components/admin/combos/ProductPicker";
import { differenceText } from "@/lib/comboSwapRules";
import { ksh } from "@/lib/comboSaving";
import { packLabel } from "@/lib/combos";

const GREEN = "#174d33";
const GOLD = "#e8c878";
const CREAM = "#fbf6e9";
const KRAFT = "#d9c3a0";

const btn: CSSProperties = { minHeight: 36, padding: "6px 12px", borderRadius: 8, fontSize: 13, cursor: "pointer", border: `1px solid ${GREEN}` };
const primaryBtn: CSSProperties = { ...btn, background: GREEN, color: "#fff" };
const ghostBtn: CSSProperties = { ...btn, background: "transparent", color: GREEN };
const chip = (bg: string, fg: string): CSSProperties => ({ display: "inline-block", fontSize: 11.5, fontWeight: 600, padding: "2px 8px", borderRadius: 999, background: bg, color: fg });

const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");
const statusWord = (s: string) => (s === "ON" ? "On" : s === "OFF" ? "Off" : "Draft");

function Thumb({ url, name }: { url: string | null; name: string }) {
  return url
    ? <img src={url} alt={name} width={48} height={48} style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 8, flex: "none" }} />
    : <span aria-hidden style={{ width: 48, height: 48, borderRadius: 8, background: KRAFT, flex: "none" }} />;
}

function OptionRow({ o, children }: { o: SwapOption; children: React.ReactNode }) {
  return (
    <li data-testid={`swap-${o.productId}-${o.packQuantity}`} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "8px 0", borderTop: `1px solid ${KRAFT}` }}>
      <Thumb url={o.imageUrl} name={o.productName} />
      <div style={{ flex: "1 1 160px", minWidth: 0 }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{o.productName}</div>
        <div style={{ fontSize: 12, opacity: 0.8 }}>{packLabel(o.packName, o.packQuantity)} · {o.quantity} · {ksh(o.unitPrice)}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4, alignItems: "center" }}>
          {o.source === "BRAND" && <span style={chip(GOLD, GREEN)}>Brand match</span>}
          {o.source === "STAFF" && <span style={chip(KRAFT, GREEN)}>Picked by hand</span>}
          <span style={{ fontSize: 12 }}>{differenceText(o.difference)}</span>
          {!o.available && <span style={chip("#fde2e2", "#9b1c1c")}>Out of stock</span>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{children}</div>
    </li>
  );
}

function SlotCard({ combo, slot, busy, run }: { combo: ComboSwaps; slot: SlotSwaps; busy: boolean; run: (f: () => Promise<ComboSwaps>) => void }) {
  const full = slot.room <= 0;
  const pick = (o: { productId: string; packQuantity: number }) => ({ productId: o.productId, packQuantity: o.packQuantity });
  return (
    <section data-testid={`slot-${slot.comboItemId}`} style={{ background: "#fff", border: `1px solid ${KRAFT}`, borderRadius: 12, padding: 12 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <Thumb url={slot.imageUrl} name={slot.productName} />
        <div style={{ flex: "1 1 160px", minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{slot.productName}</div>
          <div style={{ fontSize: 12, opacity: 0.8 }}>{packLabel(slot.packName, slot.packQuantity)} · Amount {slot.quantity} · {ksh(slot.unitPrice)}</div>
        </div>
      </div>
      {slot.swaps.length > 0 && (
        <>
          <h4 style={{ fontSize: 12, fontWeight: 700, margin: "10px 0 0", color: GREEN }}>Swaps on</h4>
          <ul>
            {slot.swaps.map((o) => (
              <OptionRow key={`${o.productId}-${o.packQuantity}`} o={o}>
                {o.replacementId && (
                  <button type="button" style={ghostBtn} disabled={busy} aria-label={`Remove ${o.productName}`}
                    onClick={() => run(() => adminComboApi.swapRemove(combo.comboId, slot.comboItemId, o.replacementId as string))}>Remove</button>
                )}
              </OptionRow>
            ))}
          </ul>
        </>
      )}
      {!full && slot.suggested.length > 0 && (
        <>
          <h4 style={{ fontSize: 12, fontWeight: 700, margin: "10px 0 0", color: GREEN }}>To check</h4>
          <ul>
            {slot.suggested.map((o) => (
              <OptionRow key={`${o.productId}-${o.packQuantity}`} o={o}>
                <button type="button" style={primaryBtn} disabled={busy} aria-label={`Confirm ${o.productName}`}
                  onClick={() => run(() => adminComboApi.swapAdd(combo.comboId, slot.comboItemId, pick(o)))}>Confirm</button>
                <button type="button" style={ghostBtn} disabled={busy} aria-label={`Not a match ${o.productName}`}
                  onClick={() => run(() => adminComboApi.swapDismiss(combo.comboId, slot.comboItemId, pick(o)))}>Not a match</button>
              </OptionRow>
            ))}
          </ul>
        </>
      )}
      <div style={{ marginTop: 10 }}>
        {full
          ? <p data-testid="swaps-full" style={{ fontSize: 13, fontWeight: 600 }}>Full: {slot.swaps.length} swaps</p>
          : <ProductPicker label="Add a swap" withPack onPick={(p) => run(() => adminComboApi.swapAdd(combo.comboId, slot.comboItemId, { productId: p.productId, packQuantity: p.packQuantity }))} />}
      </div>
    </section>
  );
}

function AdminComboSwapsPage() {
  const [list, setList] = useState<ComboSwaps[] | null>(null);
  const [q, setQ] = useState("");
  const [onlyCheck, setOnlyCheck] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try { setList(await adminComboApi.swapsAll()); } catch (e) { toast.error(messageOf(e)); setList([]); }
  };
  useEffect(() => { void load(); }, []);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (list ?? []).filter((c) => {
      if (onlyCheck && c.suggested <= 0) return false;
      if (!term) return true;
      return c.name.toLowerCase().includes(term) || c.slots.some((s) => s.productName.toLowerCase().includes(term));
    });
  }, [list, q, onlyCheck]);

  const replace = (next: ComboSwaps) => setList((cur) => (cur ?? []).map((c) => (c.comboId === next.comboId ? next : c)));
  async function run(f: () => Promise<ComboSwaps>) {
    setBusy(true);
    try { replace(await f()); } catch (e) { toast.error(messageOf(e)); } finally { setBusy(false); }
  }

  return (
    <AdminLayout title="Swaps" onReload={load}>
      <div className="admin-page-stack" style={{ background: CREAM, padding: 8, borderRadius: 12 }}>
        <div className="admin-panel" style={{ padding: 12, display: "grid", gap: 8 }}>
          <h2 className="font-display" style={{ color: GREEN, fontSize: 22 }}>Swaps</h2>
          <input className="admin-input" aria-label="Find a combo or product" placeholder="Find a combo or product" value={q} onChange={(e) => setQ(e.target.value)} style={{ minHeight: 36 }} />
          <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 36, fontSize: 14 }}>
            <input type="checkbox" checked={onlyCheck} onChange={(e) => setOnlyCheck(e.target.checked)} />
            Only combos with matches to check
          </label>
        </div>
        {list === null && <p style={{ padding: 8 }}>Loading...</p>}
        {list !== null && shown.length === 0 && <p style={{ padding: 8 }}>No combos to show.</p>}
        {shown.map((c) => {
          const open = openId === c.comboId;
          return (
            <article key={c.comboId} data-testid={`swap-combo-${c.comboId}`} className="admin-panel" style={{ padding: 12 }}>
              <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : c.comboId)}
                style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: 0, cursor: "pointer", minHeight: 36, padding: 0 }}>
                <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span className="font-display" style={{ fontSize: 18, color: GREEN }}>{c.name}</span>
                  <span style={chip(c.status === "ON" ? GREEN : KRAFT, c.status === "ON" ? "#fff" : GREEN)}>{statusWord(c.status)}</span>
                </span>
                <span style={{ display: "block", fontSize: 13, marginTop: 2 }}>{c.confirmed} swaps on · {c.suggested} to check</span>
                {c.brands.length > 0 && <span style={{ display: "block", fontSize: 12, opacity: 0.8 }}>{c.brands.join(" ↔ ")}</span>}
              </button>
              {open && (
                <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                  {c.suggested > 0 && (
                    <button type="button" style={{ ...primaryBtn, justifySelf: "start" }} disabled={busy}
                      onClick={() => void run(() => adminComboApi.swapConfirmAll(c.comboId))}>Confirm all suggested</button>
                  )}
                  {c.slots.map((s) => <SlotCard key={s.comboItemId} combo={c} slot={s} busy={busy} run={(f) => void run(f)} />)}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </AdminLayout>
  );
}

export default AdminComboSwapsPage;
