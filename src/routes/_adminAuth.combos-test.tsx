import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  MemoryRouter,
  Navigate,
  Route,
  Routes,
  UNSAFE_LocationContext,
  UNSAFE_RouteContext,
} from "react-router-dom";
import { STAFF_ADDRESSES } from "@/config/staff";
import { AdminEmbeddedContext } from "@/layouts/AdminLayout";
import { adminJson } from "@/services/adminApi";
import { ComboDraftPreview } from "@/components/admin/combos/ComboDraftPreview";
import { ComboDraftPreviewProvider, type ComboDraft } from "@/lib/comboDraftPreview";
import { COMBO_SAVED_EVENT } from "@/services/adminComboApi";
import {
  DEVICES, PANE_LABEL, ZOOMS, bezelFor, canRotate, deviceById, deviceView, effectiveLayout, hasSomethingToShow, hidePane, isFolded, layoutForKey,
  readDeviceChoice, readDraftView, readLayout, saveDeviceChoice, saveDraftView, saveLayout, widenPane,
  type DeviceChoice, type DraftView, type PaneId, type PaneLayout,
} from "@/lib/comboTestView";

const AdminCombosIndexPage = lazy(() => import("@/routes/_adminAuth.admin.combos.index"));
const AdminComboEditPage = lazy(() => import("@/routes/_adminAuth.admin.combos.$id"));

/** The customer side: the test shop (VITE_TEST_SHOP_URL, default https://shop-test.momentspackaging.com). */
export const TEST_SHOP_URL = STAFF_ADDRESSES.testShopUrl.replace(/\/+$/, "");

/** Customer-side path typed in the little address bar: "/..." only; anything else falls back to /deals. */
export function customerPath(input: string): string {
  const v = input.trim();
  if (!v.startsWith("/") || v.startsWith("//") || v.includes("\\")) return "/deals";
  return v;
}

/**
 * The iframe address: a one-time code from the store (POST /api/v1/auth/test-pass with this staff session) that the
 * test shop swaps for its own test pass, so the frame never bounces to a sign-in. Without a code: the plain page.
 */
async function frameUrl(path: string): Promise<string> {
  try {
    const { code } = await adminJson<{ code: string }>("/api/v1/auth/test-pass", { method: "POST" });
    if (code) {
      const params = new URLSearchParams({ code, next: path });
      return `${TEST_SHOP_URL}/auth/test-pass#${params.toString()}`;
    }
  } catch {
    /* the shop shows its own "no test pass" note; Reload tries again */
  }
  return `${TEST_SHOP_URL}${path}`;
}

/**
 * The staff combo screens, shown in the page (not a frame). They link to /admin/combos/..., so they get their own
 * in-memory router: the page's own address stays /combos-test.
 */
const StaffSide = memo(function StaffSide({ onDraft }: { onDraft: (d: ComboDraft | null) => void }) {
  const sink = useMemo(() => ({ publish: onDraft }), [onDraft]);
  return (
    <ComboDraftPreviewProvider sink={sink}>
    <UNSAFE_LocationContext.Provider value={null as never}>
      <UNSAFE_RouteContext.Provider value={{ outlet: null, matches: [], isDataRoute: false }}>
        <MemoryRouter initialEntries={["/admin/combos"]}>
          <AdminEmbeddedContext.Provider value={true}>
            <Suspense fallback={<p style={{ padding: 12 }}>Loading…</p>}>
              <Routes>
                <Route path="/admin/combos" element={<AdminCombosIndexPage />} />
                <Route path="/admin/combos/:id" element={<AdminComboEditPage />} />
                <Route path="*" element={<Navigate to="/admin/combos" replace />} />
              </Routes>
            </Suspense>
          </AdminEmbeddedContext.Provider>
        </MemoryRouter>
      </UNSAFE_RouteContext.Provider>
    </UNSAFE_LocationContext.Provider>
    </ComboDraftPreviewProvider>
  );
});

function useBoxSize(ref: React.RefObject<HTMLElement | null>): { width: number; height: number } {
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setBox({ width: el.clientWidth, height: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

const STAGE_PAD = 16;

/** The customer page at a device's true size, scaled to fit the pane, inside a device frame. */
function DeviceStage({ src, frameKey, choice }: { src: string; frameKey: number; choice: DeviceChoice }) {
  const stage = useRef<HTMLDivElement>(null);
  const box = useBoxSize(stage);
  const device = deviceById(choice.device);
  const fit = device.kind === "fit";
  const view = deviceView(device, choice.rotated, choice.zoom, {
    width: Math.max(0, box.width - (fit ? 0 : STAGE_PAD * 2)),
    height: Math.max(0, box.height - (fit ? 0 : STAGE_PAD * 2 + 22)),
  });
  const bezel = bezelFor(device.kind);
  const radius = device.kind === "phone" ? 44 : device.kind === "tablet" ? 30 : 12;
  return (
    <div ref={stage} className="relative min-h-0 flex-1 overflow-auto bg-[#ece6da]" data-testid="device-stage">
      {fit ? (
        <iframe key={frameKey} title="Customer side" src={src} className="block h-full w-full border-0 bg-white" />
      ) : (
        <div className="flex min-h-full min-w-full flex-col items-center" style={{ padding: STAGE_PAD, width: "max-content" }}>
          <div style={{ margin: "0 auto", width: view.outerWidth, height: view.outerHeight }}>
            <div
              data-testid="device-frame"
              style={{
                width: view.width + bezel * 2, height: view.height + bezel * 2, padding: bezel, borderRadius: radius,
                background: "#15171a", boxShadow: "0 18px 40px -14px rgba(0,0,0,.45), inset 0 0 0 2px #3a3d42",
                transform: `scale(${view.scale})`, transformOrigin: "top left",
              }}
            >
              <iframe
                key={frameKey}
                title="Customer side"
                src={src}
                width={view.width}
                height={view.height}
                style={{ display: "block", border: 0, background: "white", borderRadius: Math.max(0, radius - bezel), width: view.width, height: view.height }}
              />
            </div>
          </div>
          <p className="mt-2 text-center text-[12px] font-medium text-[#4a5249]" data-testid="device-caption">{device.label}: {view.caption}</p>
        </div>
      )}
    </div>
  );
}

function CustomerSide({ path, onGo, frameKey, src, onReload, onBackToPreview }: {
  path: string;
  onGo: (p: string) => void;
  frameKey: number;
  src: string | null;
  onReload: () => void;
  /** Given while a combo is open: the way back to the live preview. */
  onBackToPreview?: () => void;
}) {
  const [typed, setTyped] = useState(path);
  const [choice, setChoice] = useState<DeviceChoice>(() => readDeviceChoice());
  useEffect(() => setTyped(path), [path]);
  useEffect(() => saveDeviceChoice(choice), [choice]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onGo(customerPath(typed));
  };
  const device = deviceById(choice.device);
  return (
    <div className="flex h-full min-h-0 flex-col">
      {onBackToPreview && (
        <div className="border-b border-[#e6e0d4] bg-white p-2">
          <button type="button" className="rounded-[4px] border bg-white px-2 py-1 text-[13px]" onClick={onBackToPreview}>Back to the live preview</button>
        </div>
      )}
      <form onSubmit={submit} className="flex flex-wrap items-center gap-1.5 border-b border-[#e6e0d4] bg-white p-2 text-[13px]">
        <button type="button" className="rounded-[4px] border px-2 py-1" onClick={() => onGo("/deals")}>/deals</button>
        <button type="button" className="rounded-[4px] border px-2 py-1" onClick={() => onGo("/combos")}>/combos</button>
        <label htmlFor="ct-address" className="sr-only">Customer page</label>
        <input
          id="ct-address"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="/combos/a-combo"
          className="h-8 min-w-0 flex-1 rounded-[4px] border px-2"
        />
        <button type="submit" className="rounded-[4px] border px-2 py-1">Go</button>
        <button type="button" className="rounded-[4px] border bg-[#1f6b45] px-2 py-1 text-white" onClick={onReload}>Reload</button>
      </form>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#e6e0d4] bg-[#fbf9f4] px-2 py-1.5 text-[12.5px]">
        <label htmlFor="ct-device" className="sr-only">Device</label>
        <select
          id="ct-device"
          value={choice.device}
          onChange={(e) => setChoice((c) => ({ ...c, device: deviceById(e.target.value).id }))}
          className="h-7 rounded-[4px] border bg-white px-1"
        >
          {DEVICES.map((d) => (
            <option key={d.id} value={d.id}>{d.kind === "fit" ? d.label : `${d.label} (${d.width} x ${d.height})`}</option>
          ))}
        </select>
        <button
          type="button"
          className="rounded-[4px] border bg-white px-2 py-0.5 disabled:opacity-40"
          disabled={!canRotate(device)}
          aria-pressed={choice.rotated}
          onClick={() => setChoice((c) => ({ ...c, rotated: !c.rotated }))}
          title="Turn the device"
        >
          Rotate
        </button>
        <span className="ml-1 text-[#5b6259]">Zoom</span>
        <div role="group" aria-label="Zoom" className="flex gap-0.5">
          {ZOOMS.map((z) => (
            <button
              key={String(z)}
              type="button"
              aria-pressed={choice.zoom === z}
              disabled={device.kind === "fit"}
              onClick={() => setChoice((c) => ({ ...c, zoom: z }))}
              className={`rounded-[4px] border px-1.5 py-0.5 disabled:opacity-40 ${choice.zoom === z ? "bg-[#1f6b45] text-white" : "bg-white"}`}
            >
              {z === "fit" ? "Fit" : `${z}%`}
            </button>
          ))}
        </div>
      </div>
      {src ? (
        <DeviceStage src={src} frameKey={frameKey} choice={choice} />
      ) : (
        <p role="status" className="p-3 text-[13px]">Opening the test shop…</p>
      )}
    </div>
  );
}

function PaneHeader({ id, layout, setLayout }: { id: PaneId; layout: PaneLayout; setLayout: (l: PaneLayout) => void }) {
  const name = PANE_LABEL[id];
  const key = id === "customer" ? "1" : "2";
  const btn = "rounded-[4px] border bg-white px-2 py-0.5 text-[12px] hover:bg-[#f3efe6]";
  return (
    <div className="hidden items-center gap-1.5 border-b border-[#e6e0d4] bg-[#f6f2e9] px-2 py-1 md:flex">
      <h2 className="mr-auto text-[13px] font-semibold">{name}</h2>
      {layout !== id && (
        <button type="button" className={btn} onClick={() => setLayout(widenPane(id))} aria-label={`Widen ${name.toLowerCase()}`} title={`Widen (Ctrl+${key})`}>
          Widen
        </button>
      )}
      <button type="button" className={btn} onClick={() => setLayout(hidePane(id))} aria-label={`Hide ${name.toLowerCase()}`} title={`Hide (Ctrl+${key === "1" ? "2" : "1"})`}>
        Hide
      </button>
      {layout !== "both" && (
        <button type="button" className={btn} onClick={() => setLayout("both")} title="Side by side (Ctrl+0)">
          Side by side
        </button>
      )}
    </div>
  );
}

/** A folded pane: a slim bar with its name; pressing it brings both panes back side by side. */
function FoldedBar({ id, onOpen }: { id: PaneId; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Show ${PANE_LABEL[id].toLowerCase()}`}
      title={`Show ${PANE_LABEL[id].toLowerCase()} (Ctrl+0)`}
      className="hidden h-full w-full flex-col items-center gap-2 bg-[#f6f2e9] py-3 text-[12.5px] font-semibold text-[#17241c] hover:bg-[#efe8da] md:flex"
      data-testid={`folded-${id}`}
    >
      <span aria-hidden="true">{id === "customer" ? "›" : "‹"}</span>
      <span style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>{PANE_LABEL[id]}</span>
    </button>
  );
}

/** /combos-test (test staff site): customer side and staff side of combos, half each, either can be widened. */
export default function CombosTestPage() {
  const [path, setPath] = useState("/deals");
  const [frameKey, setFrameKey] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [side, setSide] = useState<"customer" | "staff">("staff");
  const [layout, setLayoutState] = useState<PaneLayout>(() => readLayout());
  const [draft, setDraft] = useState<ComboDraft | null>(null);
  const [draftView, setDraftViewState] = useState<DraftView>(() => readDraftView());
  const [realShop, setRealShop] = useState(false);
  const [openedByHand, setOpenedByHand] = useState(false);
  const pathRef = useRef(path);
  pathRef.current = path;

  const setLayout = useCallback((l: PaneLayout) => {
    setLayoutState(l);
    saveLayout(l);
    setOpenedByHand(l === "both");
  }, []);
  const setDraftView = useCallback((v: DraftView) => {
    setDraftViewState(v);
    saveDraftView(v);
  }, []);

  // The customer side folds by itself while there is nothing to preview, and opens again when there is.
  const hasPreview = hasSomethingToShow(draft);
  useEffect(() => setOpenedByHand(false), [hasPreview]);
  const shown = effectiveLayout(layout, hasPreview, openedByHand);

  const load = useCallback(async (p: string) => {
    const url = await frameUrl(p);
    setSrc(url);
    setFrameKey((k) => k + 1);
  }, []);

  useEffect(() => {
    document.title = "Combos test";
    void load(pathRef.current);
  }, [load]);

  // Anything saved on the staff side: the customer side reloads by itself.
  useEffect(() => {
    const onSaved = () => void load(pathRef.current);
    window.addEventListener(COMBO_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(COMBO_SAVED_EVENT, onSaved);
  }, [load]);

  // Ctrl+1, Ctrl+2, Ctrl+0 (or Alt with the same numbers).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const l = layoutForKey(e);
      if (!l) return;
      e.preventDefault();
      setLayout(l);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setLayout]);

  const go = (p: string) => {
    setPath(p);
    void load(p);
  };

  const paneClass = (id: PaneId) => {
    const folded = isFolded(shown, id);
    const width = folded ? "md:w-10 md:flex-none" : shown === "both" ? "md:w-1/2 md:flex-none" : "md:min-w-0 md:flex-1";
    return `${side === id ? "flex" : "hidden"} min-h-0 flex-1 flex-col md:flex ${width}`;
  };

  return (
    <div className="flex h-dvh flex-col bg-[#faf7f0] text-[#17241c]">
      <header className="border-b border-[#e6e0d4] bg-white px-3 py-2">
        <h1 className="text-[15px] font-semibold">Combos test: customer side | staff side</h1>
        <p className="mt-1 rounded-[4px] border border-yellow-300 bg-yellow-50 px-2 py-1 text-[12.5px] text-yellow-900">
          Test platform: made-up data, nothing here touches real customers
        </p>
        <div className="mt-2 flex gap-1.5 md:hidden" role="group" aria-label="Show side">
          <button type="button" aria-pressed={side === "customer"} onClick={() => setSide("customer")}
            className={`flex-1 rounded-[4px] border px-2 py-1 text-[13px] ${side === "customer" ? "bg-[#1f6b45] text-white" : "bg-white"}`}>
            Customer side
          </button>
          <button type="button" aria-pressed={side === "staff"} onClick={() => setSide("staff")}
            className={`flex-1 rounded-[4px] border px-2 py-1 text-[13px] ${side === "staff" ? "bg-[#1f6b45] text-white" : "bg-white"}`}>
            Staff side
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row" data-layout={shown}>
        {(["customer", "staff"] as const).map((id) => {
          const folded = isFolded(shown, id);
          return (
            <section
              key={id}
              aria-label={PANE_LABEL[id]}
              data-folded={folded || undefined}
              className={`${paneClass(id)} ${id === "customer" ? "md:border-r md:border-[#e6e0d4]" : ""}`}
            >
              {folded && <FoldedBar id={id} onOpen={() => setLayout("both")} />}
              {/* Folded panes stay mounted (hidden), so unsaved staff edits and the customer page survive. */}
              <div className={`flex min-h-0 flex-1 flex-col ${folded ? "md:hidden" : ""}`}>
                <PaneHeader id={id} layout={shown} setLayout={setLayout} />
                {id === "customer" ? (
                  draft && hasPreview && !realShop ? (
                    <ComboDraftPreview draft={draft} view={draftView} onView={setDraftView} onRealShop={() => setRealShop(true)} />
                  ) : (
                    <CustomerSide path={path} onGo={go} frameKey={frameKey} src={src} onReload={() => void load(path)}
                      onBackToPreview={hasPreview ? () => setRealShop(false) : undefined} />
                  )
                ) : (
                  <div className="min-h-0 flex-1 overflow-y-auto [&>.admin-shell]:h-full"><StaffSide onDraft={setDraft} /></div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
