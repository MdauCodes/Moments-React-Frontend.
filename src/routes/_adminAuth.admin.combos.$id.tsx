import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { reportAdminError } from "@/lib/adminErrorToast";
import { ProductPicker } from "@/components/admin/combos/ProductPicker";
import {
  adminComboApi, type AdminCombo, type BusinessKind, type ComboChange, type ComboPicture, type ComboSaveBody, type NeverDiscounted,
} from "@/services/adminComboApi";
import {
  COMBO_SIZES, SIZE_LABEL, MAX_REPLACEMENTS, addReplacement, fmtKes, fromLocalInput, toLocalInput,
  type ComboPriceResult, type ComboSize, type PickedProduct,
} from "@/lib/combos";

interface FormItem {
  /** The slot's id once saved: sent back so a re-save keeps the slot. */
  id?: string;
  primary: PickedProduct; quantity: number; replacements: PickedProduct[];
  /** The store's words when a pack is no longer sold (from the last save or load). */
  warning?: string | null;
  replacementWarnings: Record<string, string>;
}
interface Form {
  name: string; description: string; businessKindId: string; size: ComboSize; percentOff: string;
  startsAt: string; endsAt: string; hidden: boolean; items: FormItem[];
}

const EMPTY: Form = { name: "", description: "", businessKindId: "", size: "SMALL", percentOff: "10", startsAt: "", endsAt: "", hidden: false, items: [] };

const packKey = (r: { productId: string; packQuantity?: number | null }) => `${r.productId}:${r.packQuantity ?? 1}`;

function fromCombo(c: AdminCombo): Form {
  return {
    name: c.name, description: c.description ?? "", businessKindId: c.businessKindId ?? "", size: c.size, percentOff: String(c.percentOff),
    startsAt: toLocalInput(c.startsAt), endsAt: toLocalInput(c.endsAt), hidden: !!c.hidden,
    items: c.items.map((i) => ({
      id: i.id,
      primary: { productId: i.productId, productName: i.productName ?? i.productId, packQuantity: i.packQuantity ?? 1, packName: i.packName ?? null },
      quantity: i.quantity,
      warning: i.warning ?? null,
      replacements: (i.replacements ?? []).map((r) => ({ productId: r.productId, productName: r.productName ?? r.productId, packQuantity: r.packQuantity ?? 1, packName: r.packName ?? null })),
      replacementWarnings: Object.fromEntries((i.replacements ?? []).filter((r) => r.warning).map((r) => [packKey(r), r.warning as string])),
    })),
  };
}

function toBody(f: Form): ComboSaveBody {
  return {
    name: f.name.trim(), description: f.description, businessKindId: f.businessKindId || null, size: f.size, mode: "FIXED",
    percentOff: Number(f.percentOff) || 0, startsAt: fromLocalInput(f.startsAt), endsAt: fromLocalInput(f.endsAt), hidden: f.hidden,
    items: f.items.map((i) => ({
      id: i.id, productId: i.primary.productId, packQuantity: i.primary.packQuantity, packName: i.primary.packName, quantity: i.quantity,
      replacements: i.replacements.map((r) => ({ productId: r.productId, packQuantity: r.packQuantity, packName: r.packName })),
    })),
  };
}

function AdminComboEditPage() {
  const { id = "new" } = useParams();
  const isNew = id === "new";
  const navigate = useNavigate();
  const [form, setForm] = useState<Form>(EMPTY);
  const [combo, setCombo] = useState<AdminCombo | null>(null);
  const [kinds, setKinds] = useState<BusinessKind[]>([]);
  const [pictures, setPictures] = useState<ComboPicture[]>([]);
  const [changes, setChanges] = useState<ComboChange[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [tryResult, setTryResult] = useState<{ result: ComboPriceResult; largestPercent: number } | null>(null);
  const [tryError, setTryError] = useState<string | null>(null);
  const [pictureBusy, setPictureBusy] = useState(false);
  // Products never discounted in this combo only (the list for every combo is on the limits page).
  const [never, setNever] = useState<NeverDiscounted[]>([]);

  const loadExtras = useCallback(async (comboId: string) => {
    const [p, c, n] = await Promise.all([adminComboApi.pictures(comboId), adminComboApi.changes(comboId), adminComboApi.neverList(comboId)]);
    setPictures(p);
    setChanges(c);
    setNever(n.filter((x) => x.comboId === comboId));
  }, []);

  const load = useCallback(async () => {
    try {
      setKinds(await adminComboApi.kinds());
      if (!isNew) {
        const c = await adminComboApi.get(id);
        setCombo(c);
        setForm(fromCombo(c));
        await loadExtras(id);
      }
    } catch (e) {
      reportAdminError(e, "Failed to load the combo");
    }
  }, [id, isNew, loadExtras]);
  useEffect(() => { void load(); }, [load]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setItem = (i: number, patch: Partial<FormItem>) =>
    setForm((f) => ({ ...f, items: f.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) }));

  async function save() {
    if (!form.name.trim()) return toast.error("Give the combo a name.");
    if (form.items.length < 2) return toast.error("A combo needs at least two products.");
    setSaving(true);
    try {
      if (isNew) {
        const c = await adminComboApi.create(toBody(form));
        toast.success("Saved.");
        navigate(`/admin/combos/${c.id}`, { replace: true });
      } else {
        const c = await adminComboApi.update(id, toBody(form));
        setCombo(c);
        setForm(fromCombo(c));
        await loadExtras(id);
        toast.success("Saved. If the products changed, the picture goes back to waiting.");
      }
    } catch (e) {
      reportAdminError(e, "Could not save the combo");
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(status: "ON" | "OFF") {
    setStatusError(null);
    try {
      const c = await adminComboApi.setStatus(id, status);
      setCombo(c);
      await loadExtras(id);
      toast.success(status === "ON" ? "The combo is ON." : "The combo is OFF.");
    } catch (e) {
      // The server says why ON is refused (no approved picture, fewer than two products, dates, percent above the limit).
      setStatusError(e instanceof Error ? e.message : "Could not change the status.");
    }
  }

  async function tryIt() {
    setTryError(null);
    setTryResult(null);
    try {
      // The try runs on the form as it is now (unsaved edits included): its contents are sent as the starting lines.
      const lines = form.items.map((i) => ({ comboItemId: i.id ?? null, productId: i.primary.productId, packQuantity: i.primary.packQuantity, quantity: i.quantity }));
      setTryResult(await adminComboApi.tryIt(id, {
        rules: { mode: "FIXED", percentOff: Number(form.percentOff) || 0, keepLevel: null, steps: null, neverDiscountedThis: never.map((n) => n.productId) },
        lines, startingLines: lines,
      }));
    } catch (e) {
      setTryError(e instanceof Error ? e.message : "Could not try it.");
    }
  }

  async function pictureAction(fn: () => Promise<unknown>, ok: string) {
    setPictureBusy(true);
    try {
      await fn();
      toast.success(ok);
      setCombo(await adminComboApi.get(id));
      await loadExtras(id);
    } catch (e) {
      reportAdminError(e, "The picture action failed");
    } finally {
      setPictureBusy(false);
    }
  }

  return (
    <AdminLayout title={isNew ? "New combo" : combo?.name ?? "Combo"} onReload={load}>
      <div className="admin-page-stack" style={{ display: "grid", gap: 16, gridTemplateColumns: "minmax(0,3fr) minmax(0,2fr)" }}>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <p><Link to="/admin/combos" className="underline">All combos</Link></p>

          {combo?.hasWarnings && (
            <div className="admin-panel" role="alert" data-testid="combo-warnings" style={{ padding: 12, borderLeft: "4px solid #b45309" }}>
              <strong style={{ fontSize: 13 }}>Needs attention</strong>
              <ul style={{ fontSize: 13, marginTop: 4, paddingLeft: 18, listStyle: "disc" }}>
                {(combo.warnings ?? []).map((w) => <li key={w}>{w}</li>)}
              </ul>
            </div>
          )}

          <div className="admin-panel" style={{ padding: 16, display: "grid", gap: 12 }}>
            <div><label className="admin-label" htmlFor="c-name">Name</label>
              <input id="c-name" className="admin-input" value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
            <div><label className="admin-label" htmlFor="c-desc">Description</label>
              <textarea id="c-desc" className="admin-textarea" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} /></div>
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr 1fr" }}>
              <div><label className="admin-label" htmlFor="c-kind">Kind of business</label>
                <select id="c-kind" className="admin-select" value={form.businessKindId} onChange={(e) => set("businessKindId", e.target.value)}>
                  <option value="">None</option>
                  {kinds.filter((k) => k.active || k.id === form.businessKindId).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select></div>
              <div><label className="admin-label" htmlFor="c-size">Size</label>
                <select id="c-size" className="admin-select" value={form.size} onChange={(e) => set("size", e.target.value as ComboSize)}>
                  {COMBO_SIZES.map((s) => <option key={s} value={s}>{SIZE_LABEL[s]}</option>)}
                </select></div>
              <div><label className="admin-label" htmlFor="c-pct">Percent off</label>
                <input id="c-pct" className="admin-input" type="number" min={0} max={100} step="0.5" value={form.percentOff} onChange={(e) => set("percentOff", e.target.value)} />
                {combo && <span style={{ fontSize: 11 }}>Largest allowed: {combo.largestPercent}%</span>}</div>
            </div>
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
              <div><label className="admin-label" htmlFor="c-start">Starts</label>
                <input id="c-start" className="admin-input" type="datetime-local" value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} /></div>
              <div><label className="admin-label" htmlFor="c-end">Ends</label>
                <input id="c-end" className="admin-input" type="datetime-local" value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} /></div>
            </div>
            <label style={{ fontSize: 13 }}><input type="checkbox" checked={form.hidden} onChange={(e) => set("hidden", e.target.checked)} /> Hidden from the shop list (the link still works)</label>
          </div>

          <div className="admin-panel" style={{ padding: 16, display: "grid", gap: 12 }}>
            <h3 style={{ fontWeight: 600 }}>Products inside</h3>
            <p style={{ fontSize: 12 }}>Customers can only swap a product for one of its replacements. They cannot change quantities, add or remove.</p>
            {form.items.map((it, i) => (
              <div key={i} style={{ border: "1px solid var(--admin-border)", borderRadius: 10, padding: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13 }}>{it.primary.productName}{it.primary.packQuantity > 1 ? ` · ${it.primary.packName ?? "pack"} of ${it.primary.packQuantity}` : " · single unit"}</strong>
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <label style={{ fontSize: 12 }}>Quantity{" "}
                      <input className="admin-input" style={{ width: 80, display: "inline-block" }} type="number" min={1} value={it.quantity}
                        onChange={(e) => setItem(i, { quantity: Math.max(1, Number(e.target.value) || 1) })} /></label>
                    <button type="button" className="admin-btn admin-btn-ghost" onClick={() => set("items", form.items.filter((_, n) => n !== i))}>Remove</button>
                  </span>
                </div>
                {it.warning && <p role="alert" data-testid="item-warning" style={{ fontSize: 12, marginTop: 6, color: "#b45309" }}>{it.warning}</p>}
                <div style={{ marginTop: 8 }}>
                  <span className="admin-label">Replacements ({it.replacements.length} of {MAX_REPLACEMENTS})</span>
                  <ol style={{ margin: "6px 0", paddingLeft: 18, fontSize: 13 }}>
                    {it.replacements.map((r, n) => (
                      <li key={packKey(r)} style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>{r.productName}{r.packQuantity > 1 ? ` · ${r.packName ?? "pack"} of ${r.packQuantity}` : " · single unit"}
                          {it.replacementWarnings[packKey(r)] && <span data-testid="replacement-warning" style={{ display: "block", fontSize: 12, color: "#b45309" }}>{it.replacementWarnings[packKey(r)]}</span>}
                        </span>
                        <button type="button" className="admin-btn admin-btn-ghost" onClick={() => setItem(i, { replacements: it.replacements.filter((_, k) => k !== n) })}>Remove</button>
                      </li>
                    ))}
                  </ol>
                  {it.replacements.length < MAX_REPLACEMENTS && (
                    <ProductPicker label="Add a replacement" withPack onPick={(p) => {
                      const out = addReplacement(it.primary, it.replacements, p);
                      if (out.error) toast.error(out.error); else setItem(i, { replacements: out.list });
                    }} />
                  )}
                </div>
              </div>
            ))}
            <ProductPicker label="Add a product" withPack onPick={(p) => set("items", [...form.items, { primary: p, quantity: 1, replacements: [], replacementWarnings: {} }])} />
          </div>

          <div><button type="button" className="admin-btn admin-btn-primary" disabled={saving} onClick={() => void save()}>{saving ? "Saving…" : "Save combo"}</button></div>
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {!isNew && combo && (
            <div className="admin-panel" style={{ padding: 16 }}>
              <h3 style={{ fontWeight: 600 }}>Status: <span className={`admin-badge ${combo.status === "ON" ? "admin-badge-ok" : "admin-badge-muted"}`}>{combo.status}</span></h3>
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <button type="button" className="admin-btn admin-btn-primary" disabled={combo.status === "ON"} onClick={() => void setStatus("ON")}>Switch ON</button>
                <button type="button" className="admin-btn admin-btn-ghost" disabled={combo.status !== "ON"} onClick={() => void setStatus("OFF")}>Switch OFF</button>
              </div>
              {statusError && <p role="alert" style={{ marginTop: 8, fontSize: 13, color: "var(--admin-danger, #b91c1c)" }}>Not switched ON: {statusError}</p>}
              <p style={{ fontSize: 11, marginTop: 6 }}>ON needs an approved picture, at least two products, sensible dates and a percent within the limit. Version {combo.version}.</p>
            </div>
          )}

          {!isNew && (
            <div className="admin-panel" style={{ padding: 16 }} data-testid="never-panel">
              <h3 style={{ fontWeight: 600 }}>Never discounted in this combo</h3>
              <p style={{ fontSize: 12, margin: "4px 0 10px" }}>These products can be inside this combo but never get a discount here. (The list for every combo is set by the Super Admin.)</p>
              <ProductPicker label="Add a product" onPick={async (p) => {
                try { await adminComboApi.neverAdd(p.productId, id); await loadExtras(id); } catch (e) { reportAdminError(e, "Could not add it"); }
              }} />
              <ul style={{ marginTop: 10 }}>
                {never.length === 0 && <li style={{ fontSize: 13 }}>None.</li>}
                {never.map((n) => (
                  <li key={n.id} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--admin-border)" }}>
                    <span>{n.productName}</span>
                    <button type="button" className="admin-btn admin-btn-ghost" onClick={async () => {
                      try { await adminComboApi.neverRemove(n.id); await loadExtras(id); } catch (e) { reportAdminError(e, "Could not remove it"); }
                    }}>Remove</button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="admin-panel" style={{ padding: 16 }}>
            <h3 style={{ fontWeight: 600 }}>Try it</h3>
            {isNew ? <p style={{ fontSize: 12 }}>Save the combo first, then try the numbers here.</p> : (
              <>
                <p style={{ fontSize: 12 }}>Works out the offer on the products and rules as they are in the form now, without saving.</p>
                <button type="button" className="admin-btn admin-btn-ghost" style={{ marginTop: 8 }} onClick={() => void tryIt()}>Try it</button>
                {tryError && <p role="alert" style={{ fontSize: 13, marginTop: 8 }}>{tryError}</p>}
                {tryResult && (
                  <dl style={{ marginTop: 10, fontSize: 13, display: "grid", gap: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Normal total</dt><dd>{fmtKes(tryResult.result.normalTotal)}</dd></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Percent applied</dt><dd>{tryResult.result.percent}%{tryResult.result.cappedByLimit ? ` (cut to the limit of ${tryResult.largestPercent}%)` : ""}</dd></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Discount</dt><dd>{fmtKes(tryResult.result.discount)}</dd></div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}><dt>Customer pays</dt><dd>{fmtKes(tryResult.result.totalToPay)}</dd></div>
                    <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Can be sold now</dt><dd>{tryResult.result.sellable ? "Yes" : "No, a product is out of stock"}</dd></div>
                    {tryResult.result.lines.filter((l) => l.noDiscountReason).map((l) => (
                      <div key={`${l.comboItemId ?? ""}${l.productId}`} style={{ fontSize: 12 }}>A line gets no discount: {l.noDiscountReason}</div>
                    ))}
                  </dl>
                )}
              </>
            )}
          </div>

          {!isNew && (
            <div className="admin-panel" style={{ padding: 16 }}>
              <h3 style={{ fontWeight: 600 }}>Pictures</h3>
              <p style={{ fontSize: 12 }}>Made from the products' own photos. A picture only goes live after you approve it. Changing the products sends the picture back to waiting.</p>
              <button type="button" className="admin-btn admin-btn-ghost" style={{ margin: "8px 0" }} disabled={pictureBusy}
                onClick={() => void pictureAction(() => adminComboApi.makePicture(id), "A new picture is ready to check.")}>
                {pictureBusy ? "Working…" : "Make one with AI"}
              </button>
              <ul style={{ display: "grid", gap: 10 }}>
                {pictures.length === 0 && <li style={{ fontSize: 13 }}>No pictures yet.</li>}
                {pictures.map((p) => (
                  <li key={p.id} style={{ border: "1px solid var(--admin-border)", borderRadius: 10, padding: 8 }}>
                    <img src={p.url} alt="Combo picture" style={{ width: "100%", borderRadius: 8 }} />
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12 }}>
                        <span className={`admin-badge ${p.status === "APPROVED" ? "admin-badge-ok" : "admin-badge-muted"}`}>{p.status}</span>
                        {combo?.pictureId === p.id && p.status === "APPROVED" && <strong style={{ marginLeft: 6 }}>Live in the shop</strong>}
                        {!p.current && <span style={{ marginLeft: 6 }}>Made for an older list of products</span>}
                      </span>
                      <span style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="admin-btn admin-btn-primary" disabled={pictureBusy || p.status === "APPROVED" || !p.current}
                          onClick={() => void pictureAction(() => adminComboApi.approvePicture(id, p.id), "Approved.")}>Approve</button>
                        <button type="button" className="admin-btn admin-btn-ghost" disabled={pictureBusy || p.status === "REJECTED"}
                          onClick={() => void pictureAction(() => adminComboApi.rejectPicture(id, p.id), "Rejected.")}>Reject</button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!isNew && (
            <div className="admin-panel" style={{ padding: 16 }}>
              <h3 style={{ fontWeight: 600 }}>Change record</h3>
              <ul style={{ fontSize: 12, marginTop: 6 }}>
                {changes.length === 0 && <li>Nothing yet.</li>}
                {changes.map((c) => (
                  <li key={c.id} style={{ padding: "6px 0", borderBottom: "1px solid var(--admin-border)" }}>
                    <strong>{c.what}</strong> · {new Date(c.at).toLocaleString()}
                    <details><summary>Before and after</summary>
                      <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify({ before: c.before, after: c.after }, null, 1)}</pre>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}

export default AdminComboEditPage;
