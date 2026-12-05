// Tools on the staff combos list that depend on the shop: live shops can bring combos from test,
// test shops can copy the live products again.
import { useState } from "react";
import { isTestHost } from "@/lib/apiHost";
import { adminComboApi, type TestCatalogueRefresh } from "@/services/adminComboApi";
import { BringFromTestPanel } from "./BringFromTestPanel";

function RefreshFromLive() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TestCatalogueRefresh | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await adminComboApi.refreshTestCatalogue());
    } catch (e) {
      setError(`Could not copy the live products.${e instanceof Error && e.message ? ` ${e.message}` : ""}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-panel" style={{ fontSize: 13 }}>
      <button type="button" className="admin-btn admin-btn-ghost" disabled={busy} onClick={() => void refresh()}>
        {busy ? "Copying…" : "Refresh products from the live shop"}
      </button>
      <p className="admin-muted" style={{ margin: "6px 0 0" }}>
        The test shop copies the live products every time it starts. Use this after products change on the live shop.
      </p>
      {error && <p role="alert" style={{ color: "#b42318", margin: "6px 0 0" }}>{error}</p>}
      {result && (
        <div data-testid="refresh-result" style={{ marginTop: 6 }}>
          <div>Copied: {result.created} new, {result.updated} updated, {result.skipped} skipped</div>
          {result.skippedReasons.length > 0 && (
            <details style={{ marginTop: 4 }}>
              <summary>Why skipped</summary>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                {result.skippedReasons.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

interface Props { hostname?: string; onChanged: () => void }

export function ComboHostTools({ hostname, onChanged }: Props) {
  const host = hostname ?? (typeof window !== "undefined" ? window.location.hostname : "");
  const [open, setOpen] = useState(false);

  if (isTestHost(host)) return <RefreshFromLive />;
  return (
    <div>
      <button type="button" className="admin-btn admin-btn-ghost" onClick={() => setOpen(true)}>Bring combos from test</button>
      {open && <BringFromTestPanel onClose={() => setOpen(false)} onBrought={onChanged} />}
    </div>
  );
}
