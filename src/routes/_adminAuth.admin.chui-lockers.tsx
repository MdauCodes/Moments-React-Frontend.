import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { Forbidden } from "@/components/admin/Forbidden";
import { formatDate } from "@/components/admin/commerceUi";
import { useAuth } from "@/contexts/AdminAuthContext";
import { reportAdminError } from "@/lib/adminErrorToast";
import { chuiApi, type ChuiSettings } from "@/services/chuiApi";

const SYSTEM_WORDS = { LIVE: "The real Chui", TEST: "Chui test system", PRETEND: "Practice mode: pretend Chui" };

function ChuiLockersPage() {
  const { isAdmin } = useAuth();
  const [reloadKey, setReloadKey] = useState(0);
  if (!isAdmin) return <AdminLayout title="Chui Delivery Settings"><Forbidden resource="Chui Delivery settings" /></AdminLayout>;
  return (
    <AdminLayout title="Chui Delivery Settings" onReload={() => setReloadKey((k) => k + 1)}>
      <Settings reloadKey={reloadKey} />
    </AdminLayout>
  );
}

function Settings({ reloadKey }: { reloadKey: number }) {
  const [data, setData] = useState<ChuiSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [fee, setFee] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  function show(s: ChuiSettings) {
    setData(s);
    setEnabled(s.enabled);
    setFee(s.feeKes == null ? "" : String(s.feeKes));
  }

  useEffect(() => {
    chuiApi.settings().then(show).catch((err) => reportAdminError(err, "Failed to load Chui Delivery settings"));
  }, [reloadKey]);

  async function save() {
    setBusy("save");
    try {
      show(await chuiApi.saveSettings(enabled, fee.trim() === "" ? null : Number(fee)));
      toast.success("Saved");
    } catch (err) {
      reportAdminError(err, "Failed to save Chui Delivery settings");
    } finally {
      setBusy(null);
    }
  }

  async function updateList() {
    setBusy("list");
    try {
      // Keeps what is typed in the form and not yet saved.
      setData(await chuiApi.refreshLockers());
      toast.success("Locker list updated");
    } catch (err) {
      reportAdminError(err, "Failed to update the locker list");
      await chuiApi.settings().then(setData).catch(() => {});
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="admin-page-stack">
      <p style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>
        Customers cannot choose a parcel locker yet. The checkout step is still to be built.
      </p>
      {!data ? (
        <div className="admin-empty">Loading…</div>
      ) : (
        <>
          <div className="admin-panel" style={{ padding: 20, display: "grid", gap: 12, justifyItems: "start" }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
              <input type="checkbox" role="switch" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              Chui Delivery on
            </label>
            <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
              Fee (KES)
              <input className="admin-input" type="number" min={0} value={fee} onChange={(e) => setFee(e.target.value)} />
            </label>
            <button type="button" className="admin-btn admin-btn-primary" disabled={!!busy} onClick={() => void save()}>
              {busy === "save" && <Loader2 size={14} className="mr-1 animate-spin inline" />}
              Save
            </button>
          </div>
          <div className="admin-panel" style={{ padding: 20, display: "grid", gap: 8, justifyItems: "start", fontSize: 13 }}>
            <div>Open lockers: <b>{data.openLockers}</b></div>
            <div>List updated: <b>{data.lockersUpdatedAt ? formatDate(data.lockersUpdatedAt) : "Never"}</b></div>
            <div>Chui used: <b>{data.system ? SYSTEM_WORDS[data.system] : "Chui is not set up yet"}</b></div>
            {data.lockerListProblem && <div style={{ color: "#b91c1c" }}>{data.lockerListProblem}</div>}
            <button type="button" className="admin-btn admin-btn-ghost" disabled={!!busy} onClick={() => void updateList()}>
              {busy === "list" && <Loader2 size={14} className="mr-1 animate-spin inline" />}
              Update locker list
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default ChuiLockersPage;
