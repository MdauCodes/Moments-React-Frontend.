import { useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AdminEmbeddedContext, AdminLayout } from "@/layouts/AdminLayout";
import { reportAdminError } from "@/lib/adminErrorToast";
import { ApiError } from "@/services/adminApi";
import { ProductPicker } from "@/components/admin/combos/ProductPicker";
import { ComboStepBar } from "@/components/admin/combos/ComboStepBar";
import { BannerLivePreview } from "@/components/admin/combos/BannerLivePreview";
import { LookPanel } from "@/components/admin/combos/LookPanel";
import { AdvancedFold } from "@/components/admin/combos/AdvancedFold";
import { ToneChip, VisibilityChip } from "@/components/admin/combos/VisibilityChip";
import { usePublishComboDraft, type ComboDraft } from "@/lib/comboDraftPreview";
import {
  adminComboApi, type AdminCombo, type BusinessKind, type ComboChange, type ComboPicture, type ComboSaveBody, type ComboStockReport,
  type NeverDiscounted, type TryAnswer,
} from "@/services/adminComboApi";
import {
  BANNER_LIMITS, COMBO_SIZES, COMBO_STEPS, MAX_REPLACEMENTS, PICTURE_TYPES, SIZE_LABEL,
  addReplacement, fmtKes, fromLocalInput, kesPlain, furthestStep, noDiscountText, notSellableLines, packLabel, pictureFileProblem, pictureRefusalText,
  productBadge, slotStockFor, statusChangeText, statusRefusedText, stepProblems, toLocalInput, visibilityOf,
  type ComboCard, type ComboSize, type PickedProduct, type StepInput,
} from "@/lib/combos";
import { DEFAULT_BUTTON_TEXT, LEGACY_STYLE, presetLook, resolveLook, type ComboLook } from "@/lib/comboLook";
import { useAuth } from "@/contexts/AdminAuthContext";
import { browserStore, draftScope, dropDraft, keepDraft, keptWhen, looksOffline, readDraft, sameForm, type KeptDraft } from "@/lib/comboEditDraft";
import { useOnline } from "@/hooks/useOnline";

interface FormItem {
  /** The slot's id once saved: sent back so a re-save keeps the slot. */
  id?: string;
  primary: PickedProduct; quantity: number; replacements: PickedProduct[];
  /** The store's words when a pack is no longer sold (from the last save or load). */
  warning?: string | null;
  replacementWarnings: Record<string, string>;
  /** Which replacements the store marked as a brand match (kept when saving). Missing key = picked by hand. */
  replacementSources?: Record<string, "STAFF" | "BRAND">;
}
interface Form {
  name: string; description: string; businessKindId: string; size: ComboSize; percentOff: string;
  startsAt: string; endsAt: string; hidden: boolean; items: FormItem[];
  /** Can customers change the combo (mode FLEXIBLE with a lowest value)? */
  editable: boolean; minValue: string;
  headline: string; tagline: string; badgeText: string; buttonText: string; look: ComboLook;
}

const EMPTY: Form = {
  name: "", description: "", businessKindId: "", size: "SMALL", percentOff: "10", startsAt: "", endsAt: "", hidden: false, items: [], editable: false, minValue: "",
  headline: "", tagline: "", badgeText: "", buttonText: "", look: presetLook("BOLD"),
};

const packKey = (r: { productId: string; packQuantity?: number | null }) => `${r.productId}:${r.packQuantity ?? 1}`;

function fromCombo(c: AdminCombo): Form {
  return {
    name: c.name, description: c.description ?? "", businessKindId: c.businessKindId ?? "", size: c.size, percentOff: String(c.percentOff),
    startsAt: toLocalInput(c.startsAt), endsAt: toLocalInput(c.endsAt), hidden: !!c.hidden,
    editable: c.mode === "FLEXIBLE", minValue: c.minValue != null ? String(c.minValue) : "",
    headline: c.headline ?? "", tagline: c.tagline ?? "", badgeText: c.badgeText ?? "", buttonText: c.buttonText ?? "",
    look: resolveLook(c),
    items: c.items.map((i) => ({
      id: i.id,
      primary: { productId: i.productId, productName: i.productName ?? i.productId, packQuantity: i.packQuantity ?? 1, packName: i.packName ?? null, unit: i.unit ?? null, allowOversell: i.allowOversell === true },
      quantity: i.quantity,
      warning: i.warning ?? null,
      replacements: (i.replacements ?? []).map((r) => ({ productId: r.productId, productName: r.productName ?? r.productId, packQuantity: r.packQuantity ?? 1, packName: r.packName ?? null, unit: r.unit ?? null, allowOversell: r.allowOversell === true })),
      replacementSources: Object.fromEntries((i.replacements ?? []).filter((r) => r.source === "BRAND").map((r) => [packKey(r), "BRAND" as const])),
      replacementWarnings: Object.fromEntries((i.replacements ?? []).filter((r) => r.warning).map((r) => [packKey(r), r.warning as string])),
    })),
  };
}

const orNull = (s: string) => (s.trim() ? s.trim() : null);

function toBody(f: Form): ComboSaveBody {
  return {
    name: f.name.trim(), description: f.description, businessKindId: f.businessKindId || null, size: f.size,
    mode: f.editable ? "FLEXIBLE" : "FIXED", minValue: f.editable ? Number(f.minValue) || 0 : null,
    percentOff: Number(f.percentOff) || 0, startsAt: fromLocalInput(f.startsAt), endsAt: fromLocalInput(f.endsAt), hidden: f.hidden,
    headline: orNull(f.headline), tagline: orNull(f.tagline), badgeText: orNull(f.badgeText),
    bannerStyle: LEGACY_STYLE[f.look.preset ?? "BOLD"], bannerLook: f.look, buttonText: orNull(f.buttonText),
    items: f.items.map((i) => ({
      id: i.id, productId: i.primary.productId, packQuantity: i.primary.packQuantity, packName: i.primary.packName, quantity: i.quantity, allowOversell: i.primary.allowOversell === true,
      replacements: i.replacements.map((r) => ({ productId: r.productId, packQuantity: r.packQuantity, packName: r.packName, allowOversell: r.allowOversell === true, source: i.replacementSources?.[packKey(r)] === "BRAND" ? "BRAND" as const : "STAFF" as const })),
    })),
  };
}

const muted: CSSProperties = { fontSize: 12, color: "var(--admin-muted)" };
// Widths follow the room the editor has (not the screen): columns drop below each other when they would be squeezed.
const row2: CSSProperties = { display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))" };
const twoCols = (min: number): CSSProperties => ({ display: "grid", gap: 16, gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`, alignItems: "start" });
const card: CSSProperties = { border: "1px solid var(--admin-border)", borderRadius: 12, padding: 14, background: "var(--admin-surface)" };
const h3: CSSProperties = { fontWeight: 700, fontSize: 14, marginBottom: 6 };

function Field({ id, label, hint, children }: { id?: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label className="admin-label" htmlFor={id}>{label}</label>
      <div style={{ marginTop: 4 }}>{children}</div>
      {hint && <div style={{ ...muted, fontSize: 11, marginTop: 3 }}>{hint}</div>}
    </div>
  );
}

function Counter({ value, max }: { value: string; max: number }) {
  return <span style={{ color: value.length > max ? "var(--admin-clay)" : undefined }}>{value.length}/{max}</span>;
}

function AdminComboEditPage() {
  const { id = "new" } = useParams();
  const isNew = id === "new";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // A combo made in this flow keeps the step-by-step look until it is left; an existing one opens as tabs.
  const wizard = isNew || params.get("new") === "1";
  const step = Math.min(COMBO_STEPS.length - 1, Math.max(0, (Number(params.get("step")) || 1) - 1));

  const [form, setForm] = useState<Form>(EMPTY);
  const [dirty, setDirty] = useState(false);
  const [combo, setCombo] = useState<AdminCombo | null>(null);
  const [kinds, setKinds] = useState<BusinessKind[]>([]);
  const [pictures, setPictures] = useState<ComboPicture[]>([]);
  const [changes, setChanges] = useState<ComboChange[]>([]);
  const [never, setNever] = useState<NeverDiscounted[]>([]);
  const [saving, setSaving] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const online = useOnline();
  // Unsaved edits kept on this device (one copy per combo), and a kept copy waiting to be brought back or thrown away.
  const staffId = useAuth().user?.id ?? null;
  const draftId = draftScope(staffId, isNew ? "new" : id);
  const [offer, setOffer] = useState<KeptDraft<Form> | null>(null);
  const [pendingSave, setPendingSave] = useState(false);
  // The version a brought-back copy started from: the first save sends it, so the store refuses it when someone saved
  // in between (instead of silently undoing their changes).
  const [restoredBase, setRestoredBase] = useState<number | null>(null);
  // The version the kept copy's edits really started from. Unlike restoredBase it survives the "edited elsewhere"
  // warning, so a copy kept after that still warns when it is brought back. Null: the loaded combo's version.
  const draftBaseRef = useRef<number | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const savingRef = useRef(false);
  // Set the moment a save succeeds, before React draws again, so a waiting keep-on-device timer cannot write the
  // just-saved copy back.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const formRef = useRef(form);
  formRef.current = form;
  const pendingSaveRef = useRef(pendingSave);
  pendingSaveRef.current = pendingSave;
  const offerRef = useRef(offer);
  offerRef.current = offer;
  const comboRef = useRef<AdminCombo | null>(null);
  comboRef.current = combo;

  const loadExtras = useCallback(async (comboId: string) => {
    const [p, c, n] = await Promise.all([adminComboApi.pictures(comboId), adminComboApi.changes(comboId), adminComboApi.neverList(comboId)]);
    setPictures(p);
    setChanges(c);
    setNever(n.filter((x) => x.comboId === comboId));
  }, []);

  const reloadCombo = useCallback(async () => {
    const c = await adminComboApi.get(id);
    setCombo(c);
    return c;
  }, [id]);

  const baseVersion = restoredBase ?? combo?.version;

  /** A copy kept on this device that differs from what is on screen is offered back; one that says the same is dropped. */
  const offerKept = useCallback((onScreen: Form) => {
    const kept = readDraft<Form>(browserStore(), draftId);
    if (!kept) { setOffer(null); return; }
    if (sameForm(kept.form, onScreen)) { dropDraft(browserStore(), draftId); setOffer(null); return; }
    setOffer(kept);
  }, [draftId]);

  const load = useCallback(async () => {
    try {
      setKinds(await adminComboApi.kinds());
      if (!isNew) {
        const c = await reloadCombo();
        const f = fromCombo(c);
        setForm(f);
        setDirty(false);
        setRestoredBase(null);
        draftBaseRef.current = null;
        setLoadFailed(false);
        offerKept(f);
        await loadExtras(id);
      }
    } catch (e) {
      setLoadFailed(true);
      if (looksOffline(e)) toast.error("You are offline. The combo will load when the connection returns.");
      else reportAdminError(e, "Failed to load the combo");
    }
  }, [id, isNew, loadExtras, reloadCombo, offerKept]);
  useEffect(() => { void load(); }, [load]);
  // A new combo has nothing to load: a copy kept from an earlier visit is offered straight away.
  useEffect(() => { if (isNew) offerKept(EMPTY); }, [isNew, offerKept]);

  // Every change is kept on this device a moment after typing stops, until it is saved. A copy waiting to be
  // brought back is not written over.
  useEffect(() => {
    if (!dirty || offer) return;
    const t = window.setTimeout(() => {
      if (!dirtyRef.current || savingRef.current) return;
      keepDraft(browserStore(), draftId, { form, baseVersion: draftBaseRef.current ?? baseVersion ?? null, savedAt: Date.now(), pendingSave });
    }, 300);
    return () => window.clearTimeout(t);
  }, [form, dirty, offer, draftId, baseVersion, pendingSave]);

  function bringBack() {
    if (!offer) return;
    setForm(offer.form);
    setDirty(true);
    setProblems([]);
    // Waiting to be saved: only while still offline (online, Save changes is pressed as usual).
    if (offer.pendingSave && typeof navigator !== "undefined" && navigator.onLine === false) setPendingSave(true);
    if (!isNew && combo && offer.baseVersion != null && offer.baseVersion !== combo.version) {
      setRestoredBase(offer.baseVersion);
      draftBaseRef.current = offer.baseVersion;
      toast.warning("Someone saved this combo after your changes were made. Check them before you save.", { duration: 12000 });
    }
    setOffer(null);
  }
  function throwAway() {
    dropDraft(browserStore(), draftId);
    setOffer(null);
  }

  /** Reload the open combo only. Unsaved changes stay kept on this device and are offered back after it. */
  async function reloadAsk() {
    if (dirty) {
      if (!window.confirm("Reload this combo? Your unsaved changes leave the screen but stay kept on this device, and you can bring them back.")) return;
      keepDraft(browserStore(), draftId, { form, baseVersion: draftBaseRef.current ?? baseVersion ?? null, savedAt: Date.now() });
    }
    await load();
  }

  // Warn before the tab is closed or reloaded with unsaved changes (like the product editor).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // A change to the form answers the last "cannot go on" message, so it is cleared (it stayed on screen before).
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((f) => ({ ...f, [k]: v })); setDirty(true); setProblems([]); };
  const setItem = (i: number, patch: Partial<FormItem>) => {
    setForm((f) => ({ ...f, items: f.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) }));
    setDirty(true);
    setProblems([]);
  };

  const stepInput: StepInput = {
    name: form.name, headline: form.headline, tagline: form.tagline, badgeText: form.badgeText, buttonText: form.buttonText, itemCount: form.items.length,
    percentOff: form.percentOff, largestPercent: combo?.largestPercent ?? null, startsAt: form.startsAt, endsAt: form.endsAt,
    editable: form.editable, minValue: form.minValue,
  };
  const reachable = wizard ? furthestStep(stepInput) : COMBO_STEPS.length - 1;
  // Ticks: in the wizard the steps already passed; on an existing combo, the sections with nothing left to fix.
  const done = wizard ? undefined : COMBO_STEPS.map((s, i) => i < COMBO_STEPS.length - 1 && stepProblems(s.id, stepInput).length === 0);

  const go = (i: number) => {
    setProblems([]);
    const next = new URLSearchParams(params);
    next.set("step", String(i + 1));
    setParams(next, { replace: true });
  };

  /** Someone else saved this combo first: say so in the store's words, with a way to reload their version. */
  function editedElsewhere(e: unknown): boolean {
    if (!(e instanceof ApiError) || e.code !== "COMBO_EDITED_ELSEWHERE") return false;
    // Said once: a second Save after this message is a deliberate choice. The kept copy still remembers the
    // version the edits started from.
    draftBaseRef.current ??= baseVersion ?? null;
    setRestoredBase(null);
    toast.error(e.message, { duration: 30000, action: { label: "Reload", onClick: () => { void reloadAsk(); } } });
    return true;
  }

  /** Saves the form; a new combo is created and the screen moves to it. */
  async function save(nextStep?: number): Promise<void> {
    // One save at a time (Ctrl+S twice, or the connection coming back twice, must not create two combos).
    if (savingRef.current) return;
    if (offer || (!isNew && !combo)) return;
    if (!form.name.trim()) { setProblems(["Give the combo a name."]); go(0); return; }
    if (typeof navigator !== "undefined" && navigator.onLine === false) { waitToSave(); return; }
    // A combo that is not a draft gets the same step checks the store runs, before anything is sent.
    if (!isNew && combo?.status !== "DRAFT") {
      const bad = COMBO_STEPS.findIndex((s) => stepProblems(s.id, stepInput).length > 0);
      if (bad >= 0) { const p = COMBO_STEPS.flatMap((s) => stepProblems(s.id, stepInput)); setProblems(p); toast.error(p[0]); go(bad); return; }
    }
    setSaving(true);
    savingRef.current = true;
    const sent = form;
    let saved = false;
    try {
      if (isNew) {
        const c = await adminComboApi.create(toBody(form));
        dropDraft(browserStore(), draftId);
        dirtyRef.current = false;
        // Typed while it was saving: kept under the new combo, offered back once it opens.
        if (!sameForm(formRef.current, sent)) keepDraft(browserStore(), draftScope(staffId, c.id), { form: formRef.current, baseVersion: c.version, savedAt: Date.now() });
        setPendingSave(false);
        setDirty(false);
        toast.success("Saved as a draft.");
        saved = true;
        navigate(`/admin/combos/${c.id}?new=1&step=${(nextStep ?? step) + 1}`, { replace: true });
      } else {
        const c = await adminComboApi.update(id, { ...toBody(form), version: baseVersion });
        setPendingSave(false);
        setRestoredBase(null);
        draftBaseRef.current = null;
        setCombo(c);
        if (sameForm(formRef.current, sent)) {
          dropDraft(browserStore(), draftId);
          dirtyRef.current = false;
          setForm(fromCombo(c));
          setDirty(false);
        }
        // else: typed while it was saving; those edits stay on screen, unsaved, and are kept on the device.
        saved = true;
        await loadExtras(id);
        toast.success(c.pictureId && !c.pictureCurrent ? "Saved. The picture waits for a new yes (the products changed)." : "Saved.");
        if (nextStep != null) go(nextStep);
      }
    } catch (e) {
      if (looksOffline(e)) waitToSave();
      else if (!editedElsewhere(e)) reportAdminError(e, "Could not save the combo");
    } finally {
      setSaving(false);
      savingRef.current = false;
      // The keep timer skips writing during a save: after one that did not succeed, keep what is on screen now.
      if (!saved && dirtyRef.current && !offerRef.current) {
        keepDraft(browserStore(), draftId, { form: formRef.current, baseVersion: draftBaseRef.current ?? baseVersion ?? null, savedAt: Date.now(), pendingSave: pendingSaveRef.current });
      }
    }
  }

  /** Offline: keep the changes on this device and save them by itself when the connection returns. */
  function waitToSave() {
    setPendingSave(true);
    pendingSaveRef.current = true;
    keepDraft(browserStore(), draftId, { form: formRef.current, baseVersion: draftBaseRef.current ?? baseVersion ?? null, savedAt: Date.now(), pendingSave: true });
    toast.warning("You are offline. Your changes are kept on this device and will be saved when the connection returns.");
  }

  // Back online: a save asked for while offline goes ahead; other unsaved changes get a button to save them now.
  const saveRef = useRef(save);
  saveRef.current = save;
  const loadRef = useRef(load);
  loadRef.current = load;
  const isNewRef = useRef(isNew);
  isNewRef.current = isNew;
  const stateRef = useRef({ dirty, pendingSave });
  stateRef.current = { dirty, pendingSave };
  useEffect(() => {
    const back = () => {
      // The combo never loaded (opened while offline): load it now; kept changes are offered once it is here.
      if (!isNewRef.current && !comboRef.current) { void loadRef.current(); return; }
      if (stateRef.current.pendingSave) { toast.info("Back online. Saving your changes."); void saveRef.current(); }
      else if (stateRef.current.dirty) toast.info("Back online. Your changes are not saved yet.", { duration: 15000, action: { label: "Save changes now", onClick: () => { void saveRef.current(); } } });
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);

  // Ctrl+S (Cmd+S on a Mac) saves, like most editors.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (stateRef.current.dirty || isNew) void saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isNew]);

  /** Sets the start to now and saves (other unsaved changes are saved with it). */
  async function startNow(): Promise<void> {
    const ask = dirty
      ? "Start now? Customers will see the combo straight away. Your other unsaved changes are saved too."
      : "Start now? Customers will see the combo straight away.";
    if (!window.confirm(ask)) return;
    if (savingRef.current) return;
    setSaving(true);
    savingRef.current = true;
    try {
      const c = await adminComboApi.update(id, { ...toBody(form), startsAt: new Date().toISOString(), version: baseVersion });
      setRestoredBase(null);
      draftBaseRef.current = null;
      dropDraft(browserStore(), draftId);
      dirtyRef.current = false;
      setPendingSave(false);
      setCombo(c);
      setForm(fromCombo(c));
      setDirty(false);
      await loadExtras(id);
      const v = visibilityOf(c);
      if (v.state === "LIVE") toast.success(`Started. ${v.sentence}.`); else toast.warning(`Started, but not live: ${v.sentence}.`);
    } catch (e) {
      if (!editedElsewhere(e)) reportAdminError(e, "Could not start the combo");
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  }

  async function next() {
    const p = stepProblems(COMBO_STEPS[step].id, stepInput);
    if (wizard && p.length > 0) { setProblems(p); return; }
    if (wizard && (dirty || isNew)) { await save(step + 1); return; }
    go(step + 1);
  }

  const kindName = kinds.find((k) => k.id === form.businessKindId)?.name ?? null;
  const livePicture = pictures.find((p) => p.id === combo?.pictureId && p.status === "APPROVED") ?? null;
  const previewCard: ComboCard = {
    id: combo?.id ?? "preview", slug: combo?.slug ?? "preview", name: form.name || "Combo name", kind: kindName, size: form.size,
    pictureUrl: livePicture?.url ?? pictures.find((p) => p.status !== "REJECTED")?.url ?? null,
    percent: Number(form.percentOff) || 0, version: combo?.version ?? 1, inStock: true,
    headline: form.headline, tagline: form.tagline, badgeText: form.badgeText, buttonText: form.buttonText,
    bannerStyle: LEGACY_STYLE[form.look.preset ?? "BOLD"], bannerLook: form.look,
    // What the shop's own card shows too: the New tag (from its start date, else when it was made, as the store does), the end date, and for a
    // combo customers may change, "From" its lowest value.
    newSince: fromLocalInput(form.startsAt) ?? combo?.createdAt ?? new Date().toISOString(), endsAt: fromLocalInput(form.endsAt),
    editable: form.editable, fromValue: form.editable && Number(form.minValue) > 0 ? Number(form.minValue) : null,
  };
  const previewItems = form.items.map((i) => ({
    name: i.primary.productName, packName: i.primary.packQuantity > 1 ? packLabel(i.primary.packName, i.primary.packQuantity) : null,
    quantity: i.quantity, replacementCount: i.replacements.length, productId: i.primary.productId, unit: i.primary.unit ?? null,
  }));

  // Nothing to edit until a kept copy is answered, or while an existing combo has not loaded (typing would write over the kept copy).
  const blocked = !!offer || (!isNew && !combo);

  // Inside the test page the preview lives on its left pane: hand it the draft, and do not draw it here too.
  const embedded = useContext(AdminEmbeddedContext);
  const neverIdList = never.map((n) => n.productId).join(",");
  const draft: ComboDraft = useMemo(() => ({
    comboId: isNew ? null : id,
    card: previewCard, items: previewItems, look: form.look, description: form.description,
    lines: form.items.map((i) => ({
      comboItemId: i.id ?? null, productId: i.primary.productId, packQuantity: i.primary.packQuantity, quantity: i.quantity,
      name: i.primary.productName, packName: i.primary.packQuantity > 1 ? packLabel(i.primary.packName, i.primary.packQuantity) : null, unit: i.primary.unit ?? null,
    })),
    percentOff: Number(form.percentOff) || 0,
    neverIds: neverIdList ? neverIdList.split(",") : [],
    // previewCard and previewItems are rebuilt from exactly these values on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [form, combo, pictures, kindName, isNew, id, neverIdList]);
  usePublishComboDraft(draft);
  const bannerPreview = embedded ? null : <BannerLivePreview card={previewCard} items={previewItems} look={form.look} draft={draft} />;
  const pad = embedded ? 10 : 16;

  return (
    <AdminLayout
      title={embedded ? `${isNew ? "New combo" : combo?.name ?? "Combo"} · ${wizard ? `step ${step + 1} of ${COMBO_STEPS.length}` : `version ${combo?.version ?? ""}`}${combo ? ` · ${combo.status}` : ""}` : isNew ? "New combo" : combo?.name ?? "Combo"}
      onReload={reloadAsk}
      hideHeaderSearch
      actionLabel={embedded ? "All combos" : undefined}
      onAction={embedded ? () => navigate("/admin/combos") : undefined}>
      <div className="admin-panel" style={embedded
        ? { display: "flex", flexDirection: "column" }
        : { display: "flex", flexDirection: "column", height: "calc(100dvh - 140px)", minHeight: 540, overflow: "hidden" }}>
        <header style={{ background: "var(--admin-sidebar, var(--forest))", padding: embedded ? "6px 10px" : "10px 12px", display: "grid", gap: embedded ? 4 : 8 }}>
          {!embedded && <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, color: "var(--cream)" }}>
            <span style={{ fontSize: 12, opacity: 0.85 }}>
              <Link to="/admin/combos" style={{ textDecoration: "underline", color: "inherit" }}>All combos</Link>
              {" · "}{wizard ? `New combo, step ${step + 1} of ${COMBO_STEPS.length}` : `Editing · version ${combo?.version ?? ""}`}
              {dirty && <span data-testid="unsaved-chip" style={{ marginLeft: 8, padding: "1px 8px", borderRadius: 999, background: "#fef3c7", color: "#92400e", fontWeight: 700, opacity: 1 }}>Unsaved changes</span>}
            </span>
            {!isNew && (
              <button type="button" data-testid="reload-combo" onClick={() => void reloadAsk()} disabled={!online}
                title={online ? "Get the latest saved copy of this combo without reloading the site" : "Waits for the connection"}
                style={{ flex: "0 0 auto", minHeight: 32, padding: "4px 10px", borderRadius: 8, border: "1px solid color-mix(in oklab, var(--cream) 40%, transparent)", background: "transparent", color: "inherit", font: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                Reload combo
              </button>
            )}
          </div>}
          {combo && <div style={{ color: "var(--cream)", minWidth: 0 }}><VisibilityChip combo={combo} onDark /></div>}
          <ComboStepBar current={step} reachable={reachable} mode={wizard ? "steps" : "tabs"} onGo={go} done={done} />
        </header>

        <div style={embedded ? { flex: 1, padding: pad } : { flex: 1, overflow: "auto", padding: pad }} role={wizard ? undefined : "tabpanel"}>
          {!online && (
            <div role="status" data-testid="editor-offline" style={{ ...card, padding: 10, marginBottom: 12, borderLeft: "4px solid #b45309", fontSize: 13 }}>
              <strong>You are offline.</strong> Keep editing: your changes are kept on this device.
              {pendingSave ? " They will be saved by themselves when the connection returns." : " Press Save changes and they will be saved when the connection returns."}
              {" "}Pictures, never discounted products and switching on wait for the connection.
            </div>
          )}
          {offer && (
            <div role="alert" data-testid="kept-offer" style={{ ...card, padding: 10, marginBottom: 12, borderLeft: "4px solid var(--admin-accent)", fontSize: 13, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span style={{ flex: "1 1 240px" }}>
                <strong>Unsaved changes were kept on this device</strong> ({keptWhen(offer.savedAt)}){offer.pendingSave ? ", waiting to be saved" : ""}.
              </span>
              <button type="button" className="admin-btn admin-btn-primary" onClick={bringBack}>Bring back my changes</button>
              <button type="button" className="admin-btn admin-btn-ghost" onClick={throwAway}>Throw them away</button>
            </div>
          )}
          {combo?.hasWarnings && step !== 4 && (
            <div role="alert" data-testid="combo-warnings" style={{ ...card, padding: 10, marginBottom: 12, borderLeft: "4px solid #b45309", fontSize: 12.5 }}>
              <strong>Needs attention:</strong> {(combo.warnings ?? []).join(" ")}
            </div>
          )}
          {blocked && (
            <div data-testid="editor-blocked" style={{ ...card, ...muted, fontSize: 13 }}>
              {offer ? "Choose first: bring back your kept changes, or throw them away."
                : !loadFailed && online ? "Loading the combo…"
                : <>This combo has not loaded yet{online ? "" : " (you are offline)"}. Changes kept on this device are safe and are offered once it loads.{" "}
                  {online && <button type="button" className="admin-btn admin-btn-ghost" onClick={() => void load()}>Load the combo again</button>}</>}
            </div>
          )}
          {!blocked && <>
          {step === 0 && <BasicsStep form={form} set={set} kinds={kinds} preview={bannerPreview} />}
          {step === 1 && <ProductsStep form={form} set={set} setItem={setItem} stock={combo?.stock ?? null}
            putBack={(i, it) => { setForm((f) => ({ ...f, items: [...f.items.slice(0, i), it, ...f.items.slice(i)] })); setDirty(true); }} />}
          {step === 2 && <OfferStep form={form} set={set} combo={combo} never={never} comboId={isNew ? null : id} reload={() => loadExtras(id)} />}
          {step === 3 && (
            <LookStep look={form.look} onLook={(l) => set("look", l)} preview={bannerPreview}>
              {combo
                ? <PictureStep comboId={id} combo={combo} pictures={pictures} dirty={dirty} online={online} saving={saving} onSave={() => void save()} after={async () => { await reloadCombo(); await loadExtras(id); }} />
                : <p style={muted}>Save the basics first, then add a picture here.</p>}
            </LookStep>
          )}
          {step === 4 && combo && (
            <CheckStep comboId={id} combo={combo} form={form} never={never} dirty={dirty} changes={changes} saving={saving}
              startNow={startNow} after={async () => { await reloadCombo(); await loadExtras(id); }} />
          )}
          {step === 4 && !combo && <p style={muted}>Save the basics first.</p>}
          </>}
        </div>

        <footer data-testid="combo-footer" style={{
          borderTop: "1px solid var(--admin-border)", padding: embedded ? "8px 10px" : "10px 14px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, background: "var(--admin-bg)",
          ...(embedded ? { position: "sticky", bottom: -12, zIndex: 5 } : {}),
        }}>
          <button type="button" className="admin-btn admin-btn-ghost" disabled={step === 0 || saving} onClick={() => go(step - 1)}>← Back</button>
          {/* On a phone the note takes the room beside Back and the buttons move to the next line, instead of squeezing the note. */}
          <div style={{ flex: problems.length > 0 || pendingSave || dirty ? "1 1 180px" : "1 1 0", minWidth: 0, fontSize: 12 }} aria-live="polite">
            {problems.length > 0
              ? <span role="alert" style={{ color: "var(--admin-clay)", fontWeight: 600 }}>{problems.join(" ")}</span>
              : pendingSave ? <span style={{ color: "#92400e", fontWeight: 600 }}>Kept on this device. Saves when the connection returns.</span>
              : dirty ? <span style={{ color: "#92400e", fontWeight: 600 }}>Not saved yet. Ctrl+S saves.</span> : null}
          </div>
          <button type="button" className="admin-btn admin-btn-ghost" style={{ marginLeft: "auto" }} disabled={saving || blocked || (!dirty && !isNew)} onClick={() => void save()}>
            {saving ? "Saving…" : "Save changes"}
          </button>
          {step < COMBO_STEPS.length - 1 && (
            <button type="button" className="admin-btn admin-btn-primary" disabled={saving || blocked} onClick={() => void next()}>
              {wizard && (dirty || isNew) ? "Save and next →" : "Next →"}
            </button>
          )}
          {step === COMBO_STEPS.length - 1 && wizard && (
            <button type="button" className="admin-btn admin-btn-primary" onClick={() => navigate("/admin/combos")}>Done</button>
          )}
        </footer>
      </div>
    </AdminLayout>
  );
}

type SetField = <K extends keyof Form>(k: K, v: Form[K]) => void;

// ------------------------------------------------------------------ step 1

function BasicsStep({ form, set, kinds, preview }: { form: Form; set: SetField; kinds: BusinessKind[]; preview: ReactNode | null }) {
  return (
    <div style={twoCols(300)}>
      <div style={{ display: "grid", gap: 12 }}>
        <Field id="c-name" label="Name" hint="Staff and customers see this. Say who it is for.">
          <input id="c-name" className="admin-input" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Coffee shop starter pack" />
        </Field>
        <Field id="c-desc" label="Description" hint="Shown on the combo's own page, under the banner.">
          <textarea id="c-desc" className="admin-textarea" style={{ minHeight: 56 }} rows={2} value={form.description} onChange={(e) => set("description", e.target.value)}
            placeholder="e.g. Everything a small café needs for its first busy week." />
        </Field>
        <div style={row2}>
          <Field id="c-kind" label="Kind of business">
            <select id="c-kind" className="admin-select" value={form.businessKindId} onChange={(e) => set("businessKindId", e.target.value)}>
              <option value="">None</option>
              {kinds.filter((k) => k.active || k.id === form.businessKindId).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </Field>
          <Field label="Size">
            <div role="radiogroup" aria-label="Size" style={{ display: "flex", gap: 6 }}>
              {COMBO_SIZES.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={form.size === s} onClick={() => set("size", s)}
                  className={`admin-btn ${form.size === s ? "admin-btn-primary" : "admin-btn-ghost"}`} style={{ flex: 1 }}>
                  {SIZE_LABEL[s]}
                </button>
              ))}
            </div>
          </Field>
        </div>
        <AdvancedFold label="banner words">
        <div style={{ display: "grid", gap: 10 }}>
          <Field id="c-headline" label="Headline" hint={<>Empty: the name is used. <Counter value={form.headline} max={BANNER_LIMITS.headline} /></>}>
            <input id="c-headline" className="admin-input" maxLength={BANNER_LIMITS.headline} value={form.headline} onChange={(e) => set("headline", e.target.value)}
              placeholder="e.g. Open your café with everything in one box" />
          </Field>
          <p data-testid="headline-tips" style={{ ...muted, fontSize: 11.5, margin: "-6px 0 0", padding: "6px 8px", borderRadius: 8, background: "var(--admin-bg)" }}>
            <strong>Tips:</strong> Short beats long: 4 to 7 words. Say the benefit, not the product list.
          </p>
          <Field id="c-tagline" label="Selling line" hint={<Counter value={form.tagline} max={BANNER_LIMITS.tagline} />}>
            <input id="c-tagline" className="admin-input" maxLength={BANNER_LIMITS.tagline} value={form.tagline} onChange={(e) => set("tagline", e.target.value)}
              placeholder="e.g. 100 cups, lids, sleeves and napkins. Swap any item for one you prefer." />
          </Field>
          <div style={row2}>
            <Field id="c-badge" label="Badge" hint={<>Empty: “Save X%”. <Counter value={form.badgeText} max={BANNER_LIMITS.badgeText} /></>}>
              <input id="c-badge" className="admin-input" maxLength={BANNER_LIMITS.badgeText} value={form.badgeText} onChange={(e) => set("badgeText", e.target.value)}
                placeholder="e.g. Best for new cafés" />
            </Field>
            <Field id="c-button" label="Button" hint={<>Empty: “{DEFAULT_BUTTON_TEXT}”. <Counter value={form.buttonText} max={BANNER_LIMITS.buttonText} /></>}>
              <input id="c-button" className="admin-input" maxLength={BANNER_LIMITS.buttonText} value={form.buttonText} onChange={(e) => set("buttonText", e.target.value)}
                placeholder="e.g. Get this combo" />
            </Field>
          </div>
          <p style={{ ...muted, fontSize: 11.5 }}>Colours, fonts and sizes are in step 4, Look.</p>
        </div>
        </AdvancedFold>
      </div>
      {preview && <div style={{ position: "sticky", top: 0 }}>{preview}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ step 4: look

function LookStep({ look, onLook, preview, children }: { look: ComboLook; onLook: (l: ComboLook) => void; preview: ReactNode | null; children: ReactNode }) {
  return (
    <div style={{ display: "grid", gap: 20 }}>
      {/* The picture first: every combo needs one, and the colour controls are long. */}
      <section aria-labelledby="look-picture">
        <h3 id="look-picture" style={{ ...h3, fontSize: 15 }}>Picture</h3>
        {children}
      </section>
      <section aria-labelledby="look-colours" style={{ borderTop: "1px dashed var(--admin-border)", paddingTop: 14 }}>
        <h3 id="look-colours" style={{ ...h3, fontSize: 15 }}>Banner colours, fonts and sizes</h3>
        <div style={twoCols(320)}>
          <LookPanel look={look} onChange={onLook} />
          {preview && <div style={{ position: "sticky", top: 0 }}>{preview}</div>}
        </div>
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ step 2

/** Per product: what happens when it runs out. Default is to stop at what we have. */
function OversellChoice({ name, value, onChange }: { name: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5 }}>
      <span style={muted}>If this runs out:</span>
      <select className="admin-input" style={{ padding: "2px 6px", fontSize: 11.5 }} aria-label={`If ${name} runs out`} data-testid="oversell-choice"
        value={value ? "keep" : "stop"} onChange={(e) => onChange(e.target.value === "keep")}>
        <option value="stop">Stop at what we have</option>
        <option value="keep">Keep selling (we restock fast)</option>
      </select>
    </label>
  );
}

/** A quantity box that can be empty while typing (so clearing it and typing 5 gives 5, not 15); it settles on leaving. */
function QtyInput({ value, name, onChange }: { value: number; name: string; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText((t) => (Number(t) === value ? t : String(value))); }, [value]);
  return (
    <input className="admin-input" style={{ width: 72, minHeight: 36, padding: "5px 8px" }} type="number" min={1} inputMode="numeric" value={text}
      aria-label={`Quantity of ${name}`}
      onChange={(e) => {
        setText(e.target.value);
        const n = Math.floor(Number(e.target.value));
        if (e.target.value !== "" && n >= 1) onChange(n);
      }}
      onBlur={() => { const n = Math.max(1, Math.floor(Number(text)) || 1); setText(String(n)); if (n !== value) onChange(n); }} />
  );
}

const smallBtn: CSSProperties = { padding: "4px 10px", fontSize: 12, minHeight: 34 };

function ProductsStep({ form, set, setItem, stock, putBack }: {
  form: Form; set: SetField; setItem: (i: number, p: Partial<FormItem>) => void; stock: ComboStockReport | null;
  putBack: (i: number, it: FormItem) => void;
}) {
  const [adding, setAdding] = useState<number | null>(null);
  const [changing, setChanging] = useState<number | null>(null);
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {!form.editable && <p style={muted} data-testid="fixed-products-note">Customers may only swap a product for one of its replacements (up to {MAX_REPLACEMENTS}). They cannot change quantities, add or take out.</p>}
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
        {form.items.length === 0 && <li style={{ ...card, ...muted }}>No products yet. Add at least two below.</li>}
        {form.items.map((it, i) => {
          const slot = slotStockFor(stock?.slots, it.id, it.primary);
          const badge = productBadge(it.primary, slot?.primary);
          // the note is about the saved quantity: it stays hidden while the quantity is changed and not saved
          const note = slot && slot.unitsNeeded === it.quantity * (it.primary.packQuantity || 1) ? slot.limitNote : null;
          return (
          <li key={it.id ?? `${packKey(it.primary)}-${i}`} style={{ ...card, padding: "8px 10px" }}>
            {/* Wraps on a phone: the name keeps its width and the quantity and Remove go under it. */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
              <span style={{ fontWeight: 800, color: "var(--admin-muted)", width: 24, flex: "0 0 auto" }}>{i + 1}</span>
              <div style={{ minWidth: 0, flex: "1 1 200px" }}>
                <strong style={{ fontSize: 13 }}>{it.primary.productName}</strong>
                <span style={{ ...muted, marginLeft: 6 }}>{packLabel(it.primary.packName, it.primary.packQuantity)}</span>
                {badge && <span style={{ marginLeft: 6 }}><ToneChip badge={badge} small testId="stock-badge" /></span>}
              </div>
              <label style={{ fontSize: 12, display: "flex", gap: 6, alignItems: "center", marginLeft: "auto" }}>Qty
                <QtyInput value={it.quantity} name={it.primary.productName} onChange={(n) => setItem(i, { quantity: n })} />
              </label>
              <button type="button" className="admin-btn admin-btn-ghost" aria-label={`Remove product ${it.primary.productName}`}
                onClick={() => {
                  set("items", form.items.filter((_, n) => n !== i));
                  setChanging(null);
                  setAdding(null);
                  toast.success(`${it.primary.productName} removed.`, { duration: 10000, action: { label: "Undo", onClick: () => putBack(i, it) } });
                }}>Remove product</button>
            </div>
            {it.warning && <p role="alert" data-testid="item-warning" style={{ fontSize: 12, margin: "4px 0 0 34px", color: "#b45309" }}>{it.warning}</p>}
            {note && <p data-testid="slot-limit-note" style={{ fontSize: 12, margin: "4px 0 0 34px", color: "#b45309" }}>{note}</p>}
            <div style={{ margin: "4px 0 0 34px" }}>
              <OversellChoice name={it.primary.productName} value={it.primary.allowOversell === true}
                onChange={(v) => setItem(i, { primary: { ...it.primary, allowOversell: v } })} />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", margin: "4px 0 0 34px" }}>
              <span style={{ ...muted, fontSize: 11.5 }}>Replacements: {it.replacements.length}</span>
              <button type="button" className="admin-btn admin-btn-ghost" style={smallBtn}
                aria-expanded={changing === i} aria-label={`Change replacements for ${it.primary.productName}`}
                onClick={() => { setChanging(changing === i ? null : i); setAdding(null); }}>
                {changing === i ? "Close replacements" : "Change replacements"}
              </button>
            </div>
            {changing === i && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", margin: "6px 0 0 34px" }}>
                {it.replacements.length === 0 && <span style={{ ...muted, fontSize: 11 }}>None yet (up to {MAX_REPLACEMENTS}).</span>}
                {it.replacements.map((r, n) => {
                  const rBadge = productBadge(r, slot?.replacements.find((x) => x.productId === r.productId && x.packQuantity === r.packQuantity));
                  return (
                  <span key={packKey(r)} title={it.replacementWarnings[packKey(r)] ?? undefined}
                    style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, padding: "2px 4px 2px 8px", borderRadius: 999, background: "var(--admin-bg)", border: "1px solid var(--admin-border)" }}>
                    {r.productName} · {packLabel(r.packName, r.packQuantity)}
                    {it.replacementSources?.[packKey(r)] === "BRAND" && <span data-testid="brand-match-chip" style={{ fontSize: 10.5, padding: "1px 6px", borderRadius: 999, background: "#e8c878", color: "#174d33", fontWeight: 600 }}>Brand match</span>}
                    {rBadge && <ToneChip badge={rBadge} small testId="replacement-stock-badge" />}
                    <OversellChoice name={r.productName} value={r.allowOversell === true}
                      onChange={(v) => setItem(i, { replacements: it.replacements.map((x, k) => (k === n ? { ...x, allowOversell: v } : x)) })} />
                    {it.replacementWarnings[packKey(r)] && <span data-testid="replacement-warning" style={{ color: "#b45309" }}>⚠ {it.replacementWarnings[packKey(r)]}</span>}
                    <button type="button" aria-label={`Remove swap ${r.productName}`} style={{ border: 0, background: "transparent", cursor: "pointer", padding: "0 6px", minHeight: 32, color: "inherit", textDecoration: "underline", fontSize: 12 }}
                      onClick={() => setItem(i, { replacements: it.replacements.filter((_, k) => k !== n) })}>Remove swap</button>
                  </span>
                  );
                })}
                {it.replacements.length < MAX_REPLACEMENTS && adding !== i && (
                  <button type="button" className="admin-btn admin-btn-ghost" style={smallBtn} onClick={() => setAdding(i)}>Add a replacement</button>
                )}
              </div>
            )}
            {adding === i && (
              <div style={{ margin: "6px 0 0 34px", display: "grid", gap: 4 }}>
                <ProductPicker label={`Replacement for ${it.primary.productName}`} withPack onPick={(p) => {
                  const out = addReplacement(it.primary, it.replacements, p);
                  if (out.error) toast.error(out.error); else { setItem(i, { replacements: out.list }); setAdding(null); }
                }} />
                <button type="button" className="admin-btn admin-btn-ghost" style={{ justifySelf: "start", fontSize: 11.5 }} onClick={() => setAdding(null)}>Close</button>
              </div>
            )}
          </li>
          );
        })}
      </ol>
      <div style={{ ...card, background: "var(--admin-bg)" }}>
        <ProductPicker label="Add a product" withPack onPick={(p) => set("items", [...form.items, { primary: p, quantity: 1, replacements: [], replacementWarnings: {} }])} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ step 3

function OfferStep({ form, set, combo, never, comboId, reload }: {
  form: Form; set: SetField; combo: AdminCombo | null; never: NeverDiscounted[]; comboId: string | null; reload: () => Promise<void>;
}) {
  const largest = combo?.largestPercent ?? null;
  const pct = Number(form.percentOff) || 0;
  const over = largest != null && pct > largest;
  const minNum = Number(form.minValue);
  const minBad = form.editable && !(Number.isFinite(minNum) && minNum > 0);
  const startingValue = combo?.stock?.startingValue ?? null;
  const startOk = startingValue != null && startingValue >= minNum;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "grid", gap: 12, minWidth: 0 }}>
        <Field id="c-pct" label="Percent off"
          hint={largest != null ? <span style={{ color: over ? "var(--admin-clay)" : undefined }}>Largest allowed: {largest}% (set by the Super Admin).</span> : "The largest allowed shows once the combo is saved."}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input id="c-pct" className="admin-input" style={{ width: 96 }} type="number" min={0} max={largest ?? 100} step="0.5" value={form.percentOff}
              aria-invalid={over || undefined} onChange={(e) => set("percentOff", e.target.value)} />
            {largest != null && (
              <input type="range" aria-label="Percent off slider" min={0} max={largest} step={0.5} value={Math.min(pct, largest)} style={{ flex: 1 }}
                onChange={(e) => set("percentOff", e.target.value)} />
            )}
          </div>
        </Field>
        <fieldset style={{ ...card, border: "1px solid var(--admin-border)", display: "grid", gap: 8, minWidth: 0 }} data-testid="editable-choice">
          <legend style={{ fontWeight: 700, fontSize: 14, padding: "0 4px" }}>Can customers change this combo?</legend>
          <label style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "flex-start" }}>
            <input type="radio" name="c-editable" style={{ marginTop: 3 }} checked={!form.editable} onChange={() => set("editable", false)} /> No, it stays as it is
          </label>
          <label style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "flex-start" }}>
            <input type="radio" name="c-editable" style={{ marginTop: 3 }} checked={form.editable} onChange={() => set("editable", true)} /> Yes, if it stays above a lowest value
          </label>
          {form.editable && (
            <div style={{ display: "grid", gap: 6 }}>
              <Field id="c-min" label="Lowest combo value (KES)" hint="Customers can change products and amounts but the combo value cannot go below this">
                <input id="c-min" className="admin-input" style={{ width: 160 }} type="number" min={1} step="1" inputMode="numeric" value={form.minValue}
                  aria-invalid={minBad || undefined} onChange={(e) => set("minValue", e.target.value)} />
              </Field>
              {minBad && <p role="alert" style={{ fontSize: 12.5, color: "var(--admin-clay)", margin: 0 }}>Set a lowest value above 0.</p>}
              {startingValue != null && !minBad && (
                <p data-testid="min-check" data-state={startOk ? "ok" : "below"} style={{
                  margin: 0, fontSize: 12.5, padding: "6px 10px", borderRadius: 8,
                  background: startOk ? "#e6f4ea" : "#fef3c7", color: startOk ? "#14532d" : "#92400e",
                }}>
                  {startOk
                    ? `Starting value ${kesPlain(startingValue)}, above the lowest value`
                    : `Its starting products come to ${kesPlain(startingValue)}, below the lowest value ${kesPlain(minNum)}`}
                </p>
              )}
            </div>
          )}
        </fieldset>
        <div style={row2}>
          <Field id="c-start" label="Starts"><input id="c-start" className="admin-input" type="datetime-local" value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} /></Field>
          <Field id="c-end" label="Ends"><input id="c-end" className="admin-input" type="datetime-local" value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} /></Field>
        </div>
      </div>
      <AdvancedFold label="hiding and never discounted products">
      <label style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "flex-start" }}><input type="checkbox" style={{ marginTop: 3 }} checked={form.hidden} onChange={(e) => set("hidden", e.target.checked)} /> Hidden from the shop list (the link still works)</label>
      <div style={{ ...card, minWidth: 0 }} data-testid="never-panel">
        <h3 style={h3}>Never discounted in this combo</h3>
        <p style={{ ...muted, marginBottom: 8 }}>Can be inside, never gets the combo discount here. The list for every combo is on the limits page.</p>
        {comboId ? (
          <>
            <ProductPicker label="Add a product" onPick={async (p) => {
              try { await adminComboApi.neverAdd(p.productId, comboId); await reload(); } catch (e) { reportAdminError(e, "Could not add it"); }
            }} />
            <ul style={{ marginTop: 8, maxHeight: 180, overflow: "auto" }}>
              {never.length === 0 && <li style={muted}>None.</li>}
              {never.map((n) => (
                <li key={n.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0", borderBottom: "1px solid var(--admin-border)", fontSize: 13 }}>
                  <span>{n.productName}</span>
                  <button type="button" className="admin-btn admin-btn-ghost" style={{ padding: "3px 8px" }} onClick={async () => {
                    try { await adminComboApi.neverRemove(n.id); await reload(); } catch (e) { reportAdminError(e, "Could not remove it"); }
                  }}>Remove</button>
                </li>
              ))}
            </ul>
          </>
        ) : <p style={muted}>Save the combo first.</p>}
      </div>
      </AdvancedFold>
    </div>
  );
}

/** Making pictures with AI is off for now (owner, 05 Dec 2026): staff upload a picture instead. */
const AI_PICTURES_ON = false;

// ------------------------------------------------------------------ step 4: picture

const PROMPT_EXAMPLES = [
  "Flat lay of the items on a kraft paper table, soft daylight",
  "On a busy café counter in the morning, warm light",
  "Neatly stacked on a clean white shelf, bright and simple",
  "Packed in a delivery bag on a market stall at dusk",
];

const PICTURE_STATUS_TEXT: Record<string, string> = { WAITING: "Waiting for a yes", APPROVED: "Approved", REJECTED: "Rejected" };

function PictureStep({ comboId, combo, pictures, dirty, online, saving, onSave, after }: {
  comboId: string; combo: AdminCombo; pictures: ComboPicture[]; dirty: boolean; online: boolean; saving: boolean; onSave: () => void; after: () => Promise<void>;
}) {
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // The store's refusal, shown under the button that was pressed (a refused file or no AI set up is not a bug to forward).
  const [refused, setRefused] = useState<{ key: string; text: string } | null>(null);

  async function act(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    setRefused(null);
    try {
      await fn(); toast.success(ok); await after();
    } catch (e) {
      const text = e instanceof ApiError ? pictureRefusalText(e.status, e.message) : null;
      if (text) { setRefused({ key, text }); toast.error(text); } else reportAdminError(e, "The picture action failed");
    } finally { setBusy(null); }
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {dirty && (
        <div role="alert" style={{ ...card, padding: 8, fontSize: 12.5, borderLeft: "4px solid #b45309", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <span style={{ flex: "1 1 220px" }}>Save first: a picture belongs to the saved list of products.</span>
          <button type="button" className="admin-btn admin-btn-primary" disabled={saving} onClick={onSave}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      )}
      {!online && <p role="status" style={{ ...muted, margin: 0 }}>Pictures wait for the connection.</p>}
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        {AI_PICTURES_ON && (
        <section style={card} aria-labelledby="pic-ai">
          <h3 id="pic-ai" style={h3}>Write a prompt, make it with AI</h3>
          <p style={{ ...muted, marginBottom: 6 }}>Made from the products' own photos; your words are added. It waits for a yes before it shows.</p>
          <textarea className="admin-textarea" style={{ minHeight: 70 }} aria-label="Prompt for the picture" maxLength={500}
            placeholder="e.g. Flat lay of the items on a kraft paper table, soft daylight" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 }} aria-label="Example prompts">
            <span style={{ ...muted, fontSize: 11 }}>Try one:</span>
            {PROMPT_EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => setPrompt(ex)}
                style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, border: "1px solid var(--admin-border)", background: "var(--admin-bg)", cursor: "pointer", textAlign: "left" }}>
                {ex}
              </button>
            ))}
          </div>
          <button type="button" className="admin-btn admin-btn-primary" style={{ marginTop: 8 }} disabled={busy != null || dirty}
            onClick={() => void act("make", () => adminComboApi.makePicture(comboId, prompt), "A new picture is ready to check.")}>
            {busy === "make" ? "Making it… (can take a minute)" : "Make with AI"}
          </button>
          {refused?.key === "make" && <p role="alert" style={{ fontSize: 12, color: "var(--admin-clay)", marginTop: 4 }}>Not made: {refused.text}</p>}
        </section>
        )}
        <section style={card} aria-labelledby="pic-up">
          <h3 id="pic-up" style={h3}>Upload a picture</h3>
          <p style={{ ...muted, marginBottom: 6 }}>PNG, JPEG or WebP, up to 8 MB. You chose it, so it is approved straight away.</p>
          <input type="file" accept={PICTURE_TYPES.join(",")} aria-label="Picture file" style={{ fontSize: 12 }} onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            setRefused(null);
            setFileProblem(f ? pictureFileProblem(f) : null);
          }} />
          {fileProblem && <p role="alert" style={{ fontSize: 12, color: "var(--admin-clay)", marginTop: 4 }}>{fileProblem}</p>}
          <button type="button" className="admin-btn admin-btn-primary" style={{ marginTop: 8, display: "flex" }} disabled={!file || !!fileProblem || busy != null || dirty || !online}
            onClick={() => file && void act("upload", () => adminComboApi.uploadPicture(comboId, file), "Uploaded and approved.")}>
            {busy === "upload" ? "Uploading…" : "Upload picture"}
          </button>
          {refused?.key === "upload" && <p role="alert" style={{ fontSize: 12, color: "var(--admin-clay)", marginTop: 4 }}>Not uploaded: {refused.text}</p>}
        </section>
      </div>
      <div>
        <h3 style={h3}>Pictures ({pictures.length})</h3>
        {pictures.length === 0 && <p style={muted}>No pictures yet.</p>}
        <ul style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", margin: 0, padding: 0, listStyle: "none" }}>
          {pictures.map((p) => {
            const live = combo.pictureId === p.id && p.status === "APPROVED" && p.current;
            return (
              <li key={p.id} style={{ ...card, padding: 6, outline: live ? "2px solid var(--admin-accent)" : undefined }}>
                <img src={p.url} alt="Combo picture" style={{ width: "100%", aspectRatio: "16/10", objectFit: "cover", borderRadius: 8 }} />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", marginTop: 4, fontSize: 11 }}>
                  <span className={`admin-badge ${p.status === "APPROVED" ? "admin-badge-ok" : "admin-badge-muted"}`}>{PICTURE_STATUS_TEXT[p.status] ?? p.status}</span>
                  {live && <strong>Live</strong>}
                  {!p.current && <span style={muted}>older products</span>}
                </div>
                {p.status !== "REJECTED" && (
                  <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
                    {p.status === "WAITING" && (
                      <button type="button" className="admin-btn admin-btn-primary" style={{ flex: 1, padding: "4px 6px" }} disabled={busy != null || !p.current}
                        onClick={() => void act(`a${p.id}`, () => adminComboApi.approvePicture(comboId, p.id), "Approved.")}>Approve</button>
                    )}
                    <button type="button" className="admin-btn admin-btn-ghost" style={{ flex: 1, padding: "4px 6px" }} disabled={busy != null}
                      onClick={() => void act(`r${p.id}`, () => adminComboApi.rejectPicture(comboId, p.id), "Rejected.")}>Reject</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ step 5

function CheckStep({ comboId, combo, form, never, dirty, changes, saving, startNow, after }: {
  comboId: string; combo: AdminCombo; form: Form; never: NeverDiscounted[]; dirty: boolean; changes: ComboChange[]; saving: boolean;
  startNow: () => Promise<void>; after: () => Promise<void>;
}) {
  const [tryResult, setTryResult] = useState<TryAnswer | null>(null);
  const [tryError, setTryError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const visibility = visibilityOf(combo);
  const [busy, setBusy] = useState(false);

  const lines = useMemo(
    () => form.items.map((i) => ({ comboItemId: i.id ?? null, productId: i.primary.productId, packQuantity: i.primary.packQuantity, quantity: i.quantity })),
    [form.items],
  );
  const neverIds = never.map((n) => n.productId).join(",");

  // The try runs on the form as it is now (unsaved edits included).
  useEffect(() => {
    let cancelled = false;
    setTryError(null);
    if (lines.length === 0) { setTryResult(null); return; }
    adminComboApi.tryIt(comboId, {
      rules: { mode: "FIXED", percentOff: Number(form.percentOff) || 0, keepLevel: null, steps: null, neverDiscountedThis: neverIds ? neverIds.split(",") : [] },
      lines, startingLines: lines,
    }).then((r) => { if (!cancelled) setTryResult(r); })
      .catch((e) => { if (!cancelled) setTryError(e instanceof Error ? e.message : "Could not try it."); });
    return () => { cancelled = true; };
  }, [comboId, lines, form.percentOff, neverIds]);

  const checks: Array<{ ok: boolean; text: string }> = [
    { ok: !!combo.pictureId && combo.pictureCurrent, text: combo.pictureId && !combo.pictureCurrent ? "The picture waits for a yes (the products changed)" : "An approved picture" },
    { ok: combo.items.length >= 2, text: "At least two products" },
    { ok: combo.percentOff > 0 && combo.percentOff <= combo.largestPercent, text: `Percent within the limit (${combo.percentOff}% of up to ${combo.largestPercent}%)` },
    { ok: !(combo.startsAt && combo.endsAt && new Date(combo.endsAt) <= new Date(combo.startsAt)), text: "Dates that make sense" },
    ...(combo.mode === "FLEXIBLE" && combo.minValue != null && combo.stock?.startingValue != null
      ? [{
        ok: combo.stock.startingValue >= combo.minValue,
        text: combo.stock.startingValue >= combo.minValue
          ? `Starting value ${kesPlain(combo.stock.startingValue)}, above the lowest value ${kesPlain(combo.minValue)}`
          : `Its starting products come to ${kesPlain(combo.stock.startingValue)}, below the lowest value ${kesPlain(combo.minValue)}`,
      }]
      : []),
    { ok: !dirty, text: "Everything saved" },
  ];

  async function setStatus(status: "ON" | "OFF") {
    setStatusError(null);
    setStatusNote(null);
    setBusy(true);
    try {
      const c = await adminComboApi.setStatus(comboId, status);
      // On is not always live: a start in the future, or a product that cannot be bought, is said in the same words.
      const text = statusChangeText(status, c);
      setStatusNote(text);
      if (status === "OFF" || visibilityOf(c).state === "LIVE") toast.success(text); else toast.warning(text);
      await after();
    } catch (e) {
      // The store says why ON is refused (picture, products, dates, percent).
      setStatusError(statusRefusedText(status, e instanceof Error ? e.message : "Could not change the status."));
    } finally {
      setBusy(false);
    }
  }

  const r = tryResult?.result;
  const cannotSell = notSellableLines(tryResult, combo);
  return (
    <div style={{ display: "grid", gap: 14 }}>
    <section data-testid="check-visibility" style={{ ...card, display: "grid", gap: 6 }} aria-label="What customers see now">
      <VisibilityChip combo={combo} />
      {visibility.reasons.length > 1 && (
        <ul data-testid="check-visibility-reasons" style={{ margin: 0, paddingLeft: 18, listStyle: "disc", fontSize: 12.5 }}>
          {visibility.reasons.map((x) => <li key={x}>{x}</li>)}
        </ul>
      )}
      {visibility.state === "SCHEDULED" && (
        <div>
          <button type="button" className="admin-btn admin-btn-primary" disabled={saving || busy} onClick={() => void startNow()}>Start now</button>
          <span style={{ ...muted, marginLeft: 8 }}>Sets the start to now and saves.</span>
        </div>
      )}
    </section>
    {((combo.stock?.beyondStock ?? []).length > 0 || (combo.stock?.leftOut ?? []).length > 0) && (
      <section data-testid="check-stock-notes" style={{ ...card, display: "grid", gap: 4, fontSize: 12.5 }} aria-label="Stock rules">
        {(combo.stock?.beyondStock ?? []).length > 0 && (
          <p data-testid="beyond-stock" style={{ margin: 0 }}>Can be sold beyond stock: {(combo.stock?.beyondStock ?? []).join(", ")}.</p>
        )}
        {(combo.stock?.leftOut ?? []).length > 0 && (
          <p data-testid="left-out" style={{ margin: 0, color: "#b45309" }}>Left out right now (nothing can fill it): {(combo.stock?.leftOut ?? []).join(", ")}. Customers get the combo without it.</p>
        )}
      </section>
    )}
    <div style={twoCols(340)}>
      <section style={card} aria-labelledby="chk-try">
        <h3 id="chk-try" style={h3}>Try it {dirty && <span style={{ ...muted, fontWeight: 400 }}>(on the unsaved form)</span>}</h3>
        {tryError && <p role="alert" style={{ fontSize: 13 }}>{tryError}</p>}
        {!r && !tryError && <p style={muted}>{lines.length === 0 ? "Add products first." : "Working it out…"}</p>}
        {r && tryResult && (
          <dl style={{ fontSize: 13, display: "grid", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Normal total</dt><dd>{fmtKes(r.normalTotal)}</dd></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Percent applied</dt><dd>{r.percent}%{r.cappedByLimit ? ` (cut to the limit of ${tryResult.largestPercent}%)` : ""}</dd></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Discount</dt><dd>{fmtKes(r.discount)}</dd></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 15 }}><dt>Customer pays</dt><dd>{fmtKes(r.totalToPay)}</dd></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><dt>Can be sold now</dt><dd>{r.sellable ? "Yes" : "No"}</dd></div>
            {cannotSell.length > 0 && (
              <ul data-testid="not-sellable" style={{ margin: 0, paddingLeft: 16, listStyle: "disc", fontSize: 12.5, color: "var(--admin-clay)" }}>
                {cannotSell.map((x) => <li key={x}>{x}</li>)}
              </ul>
            )}
            {r.lines.filter((l) => l.noDiscountReason).map((l) => (
              <div key={`${l.comboItemId ?? ""}${l.productId}`} style={{ fontSize: 12, color: "#b45309" }}>
                {form.items.find((i) => i.primary.productId === l.productId)?.primary.productName ?? "A line"} gets no discount: {noDiscountText(l.noDiscountReason)}
              </div>
            ))}
          </dl>
        )}
        {(combo.warnings ?? []).length > 0 && (
          <div role="alert" data-testid="combo-warnings" style={{ marginTop: 10, fontSize: 12.5, borderLeft: "4px solid #b45309", paddingLeft: 8 }}>
            <strong>Warnings</strong>
            <ul style={{ paddingLeft: 16, listStyle: "disc" }}>{(combo.warnings ?? []).map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
      </section>

      <section style={card} aria-labelledby="chk-on">
        <h3 id="chk-on" style={h3}>Switch on</h3>
        <ul style={{ margin: "0 0 10px", padding: 0, listStyle: "none", display: "grid", gap: 4, fontSize: 13 }}>
          {checks.map((c) => (
            <li key={c.text} style={{ display: "flex", gap: 8 }}>
              <span aria-hidden="true" style={{ color: c.ok ? "var(--admin-accent)" : "var(--admin-clay)", fontWeight: 800 }}>{c.ok ? "✓" : "✕"}</span>
              <span>{c.text}<span className="sr-only">{c.ok ? ": done" : ": not yet"}</span></span>
            </li>
          ))}
        </ul>
        {/* One switch instead of two buttons and a badge (owner, 10 Dec 2026). Off asks first: customers lose it at once. */}
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button
            type="button"
            role="switch"
            aria-checked={combo.status === "ON"}
            aria-label="Combo switched on"
            data-testid="combo-switch"
            disabled={busy || (combo.status !== "ON" && dirty)}
            title={combo.status !== "ON" && dirty ? "Save first, then switch on" : undefined}
            onClick={() => {
              if (combo.status === "ON") {
                if (!window.confirm("Switch this combo OFF? Customers stop seeing it and cannot buy it until it is switched on again.")) return;
                void setStatus("OFF");
              } else {
                void setStatus("ON");
              }
            }}
            style={{
              position: "relative", width: 52, height: 28, borderRadius: 999, border: "none", padding: 0,
              cursor: busy ? "wait" : "pointer", opacity: busy || (combo.status !== "ON" && dirty) ? 0.5 : 1,
              background: combo.status === "ON" ? "var(--admin-accent)" : "var(--admin-border)", transition: "background .15s",
            }}
          >
            <span aria-hidden="true" style={{
              position: "absolute", top: 3, left: combo.status === "ON" ? 27 : 3, width: 22, height: 22, borderRadius: 999,
              background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.25)", transition: "left .15s",
            }} />
          </button>
          <span style={{ fontWeight: 700, fontSize: 14 }}>{combo.status === "ON" ? "ON" : "OFF"}</span>
          {busy && <span style={{ fontSize: 12, color: "var(--admin-muted)" }}>Saving…</span>}
        </div>
        {statusError && <p role="alert" style={{ marginTop: 8, fontSize: 13, color: "var(--admin-clay)" }}>{statusError}</p>}
        {statusNote && !statusError && <p role="status" data-testid="status-note" style={{ marginTop: 8, fontSize: 13 }}>{statusNote}</p>}
        <details style={{ marginTop: 12, fontSize: 12 }}>
          <summary style={{ cursor: "pointer" }}>Change record ({changes.length})</summary>
          <ul style={{ maxHeight: 160, overflow: "auto", marginTop: 4 }}>
            {changes.length === 0 && <li>Nothing yet.</li>}
            {changes.map((c) => (
              <li key={c.id} style={{ padding: "4px 0", borderBottom: "1px solid var(--admin-border)" }}>
                <strong>{c.what}</strong> · {new Date(c.at).toLocaleString()}
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
    </div>
  );
}

export default AdminComboEditPage;
