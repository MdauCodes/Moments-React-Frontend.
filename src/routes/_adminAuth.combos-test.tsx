import { Suspense, lazy, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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
import { COMBO_SAVED_EVENT } from "@/services/adminComboApi";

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
function StaffSide() {
  return (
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
  );
}

function CustomerSide({ path, onGo, frameKey, src, onReload }: {
  path: string;
  onGo: (p: string) => void;
  frameKey: number;
  src: string | null;
  onReload: () => void;
}) {
  const [typed, setTyped] = useState(path);
  useEffect(() => setTyped(path), [path]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onGo(customerPath(typed));
  };
  return (
    <div className="flex h-full min-h-0 flex-col">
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
      {src ? (
        <iframe key={frameKey} title="Customer side" src={src} className="min-h-0 w-full flex-1 border-0 bg-white" />
      ) : (
        <p role="status" className="p-3 text-[13px]">Opening the test shop…</p>
      )}
    </div>
  );
}

/** /combos-test (test staff site): customer side and staff side of combos, side by side. */
export default function CombosTestPage() {
  const [path, setPath] = useState("/deals");
  const [frameKey, setFrameKey] = useState(0);
  const [src, setSrc] = useState<string | null>(null);
  const [side, setSide] = useState<"customer" | "staff">("staff");
  const pathRef = useRef(path);
  pathRef.current = path;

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

  const go = (p: string) => {
    setPath(p);
    void load(p);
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
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <section aria-label="Customer side" className={`${side === "customer" ? "flex" : "hidden"} min-h-0 flex-1 flex-col md:flex md:w-1/2 md:border-r md:border-[#e6e0d4]`}>
          <CustomerSide path={path} onGo={go} frameKey={frameKey} src={src} onReload={() => void load(path)} />
        </section>
        <section aria-label="Staff side" className={`${side === "staff" ? "block" : "hidden"} min-h-0 flex-1 overflow-y-auto md:block md:w-1/2`}>
          <StaffSide />
        </section>
      </div>
    </div>
  );
}
