import { useEffect, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { adminProfitApi, type MarkupPreview, type MarkupState } from "@/services/adminProfitApi";
import { fmtKshPlain, fmtPct } from "@/lib/comboProfit";

/** Super Admin only (the page decides). */
export function MarkupSection({ onChanged }: { onChanged?: () => void }) {
  const [state, setState] = useState<MarkupState | null>(null);
  const [pct, setPct] = useState("0");
  const [on, setOn] = useState(false);
  const [preview, setPreview] = useState<MarkupPreview | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    adminProfitApi.markup().then((m) => {
      if (!live) return;
      setState(m); setPct(String(m.markupPercent)); setOn(m.markupOn);
    }).catch((e) => { if (live) setError(e instanceof Error ? e.message : "Could not load the markup"); });
    return () => { live = false; };
  }, []);

  const p = Number(pct);
  const valid = pct.trim() !== "" && Number.isFinite(p) && p >= 0;

  async function runPreview() {
    if (!valid) return;
    setBusy(true); setError(null); setDone(null);
    try { setPreview(await adminProfitApi.previewMarkup(p, on)); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not preview"); }
    finally { setBusy(false); }
  }

  async function apply() {
    setBusy(true); setError(null);
    try {
      const m = await adminProfitApi.saveMarkup(p, on);
      setState(m); setPreview(null); setConfirmOpen(false);
      setDone("Saved. Prices are being updated.");
      onChanged?.();
    } catch (e) {
      setConfirmOpen(false);
      setError(e instanceof Error ? e.message : "Could not save the markup");
    } finally { setBusy(false); }
  }

  return (
    <section className="admin-panel" style={{ padding: 16 }} aria-labelledby="markup-h">
      <h3 id="markup-h" style={{ fontWeight: 600 }}>Online markup</h3>
      <p style={{ fontSize: 13, margin: "4px 0" }}>
        Right now: <strong>{state ? (state.markupOn ? `ON at ${fmtPct(state.markupPercent)}%` : `OFF (${fmtPct(state.markupPercent)}%)`) : "loading"}</strong>
      </p>
      <p style={{ fontSize: 12, marginBottom: 10 }}>Pack prices follow at the same time. Prices only change again when Riseller&apos;s price changes.</p>
      <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
        <label style={{ fontSize: 13 }}>Markup percent
          <input className="admin-input" type="number" min={0} step="0.5" value={pct} onChange={(e) => { setPct(e.target.value); setPreview(null); }} />
        </label>
        <label style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
          <Switch checked={on} onCheckedChange={(v) => { setOn(v); setPreview(null); }} aria-label="Markup on" /> Markup on
        </label>
        <button type="button" className="admin-btn admin-btn-primary" disabled={busy || !valid} onClick={() => void runPreview()}>Preview</button>
      </div>
      {error && <p role="alert" style={{ color: "#b91c1c", fontSize: 13, marginTop: 8 }}>{error}</p>}
      {done && <p style={{ fontSize: 13, marginTop: 8 }}>{done}</p>}

      {preview && (
        <div style={{ marginTop: 12 }}>
          <p style={{ fontSize: 13 }}>
            {preview.productsChanging} of {preview.productsChecked} products would change price.{" "}
            {preview.adminPricedSkipped} products priced by hand are skipped.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", fontSize: 12, marginTop: 6 }}>
              <thead><tr style={{ textAlign: "left" }}><th>Product</th><th>Riseller price</th><th>Price now</th><th>Price after</th></tr></thead>
              <tbody>
                {preview.examples.map((x) => (
                  <tr key={x.productId}><td>{x.name}</td><td>{fmtKshPlain(x.risellerPrice)}</td><td>{fmtKshPlain(x.priceNow)}</td><td>{fmtKshPlain(x.priceAfter)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="admin-btn admin-btn-primary" style={{ marginTop: 10 }} onClick={() => setConfirmOpen(true)}>Apply this markup</button>
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change live prices?</AlertDialogTitle>
            <AlertDialogDescription>
              This changes live prices in the shop for {preview?.productsChanging ?? 0} products, and pack prices follow. Customers will see the new prices straight away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); void apply(); }}>Change live prices</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
