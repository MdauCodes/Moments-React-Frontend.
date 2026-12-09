// Live shop only: brings combos made on the test shop over to the live shop. They arrive switched off.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "@/services/adminApi";
import { adminComboApi, type FromTestCombo, type FromTestResult } from "@/services/adminComboApi";

const NOT_SET_UP = "Bringing combos from test is not set up on this shop yet.";

/** Plain words for a failed call; 404 or 503 means the link to the test store is not set up. */
export function fromTestErrorText(e: unknown, fallback: string): string {
  if (e instanceof ApiError && (e.status === 404 || e.status === 503)) return NOT_SET_UP;
  if (e instanceof Error && e.message) return `${fallback} ${e.message}`;
  return fallback;
}

interface Props { onClose: () => void; onBrought: () => void }

export function BringFromTestPanel({ onClose, onBrought }: Props) {
  const [rows, setRows] = useState<FromTestCombo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bringing, setBringing] = useState(false);
  const [results, setResults] = useState<FromTestResult[] | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await adminComboApi.fromTestList());
    } catch (e) {
      setError(fromTestErrorText(e, "Could not load the test combos."));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, []);

  const ready = useMemo(() => rows.filter((r) => r.status === "READY"), [rows]);
  const allPicked = ready.length > 0 && ready.every((r) => picked.has(r.testId));
  const nameOf = (testId: string) => rows.find((r) => r.testId === testId)?.name ?? testId;

  const toggle = (id: string) => setPicked((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(ready.map((r) => r.testId)));

  const bring = async () => {
    if (picked.size === 0) return;
    setBringing(true);
    setError(null);
    try {
      const res = await adminComboApi.fromTestBring([...picked]);
      setResults(res);
      setPicked(new Set());
      onBrought();
      await load();
    } catch (e) {
      setError(fromTestErrorText(e, "Could not bring the combos."));
    } finally {
      setBringing(false);
    }
  };

  return (
    <div className="admin-modal-backdrop" onClick={onClose}>
      <div className="admin-modal" role="dialog" aria-label="Bring combos from test" style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
        <div className="admin-toolbar">
          <h2>Bring combos from test</h2>
          <button type="button" className="admin-btn admin-btn-ghost" onClick={onClose}>Close</button>
        </div>

        {error && <p role="alert" style={{ color: "#b42318", fontSize: 13 }}>{error}</p>}

        {results && (
          <div className="admin-panel" data-testid="bring-results" style={{ marginBottom: 12 }}>
            <p style={{ fontSize: 13, fontWeight: 600, margin: 0 }}>Brought combos arrive switched off. Check them, then switch them on.</p>
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 13 }}>
              {results.map((r) => (
                <li key={r.testId}>
                  {nameOf(r.testId)}:{" "}
                  {r.ok ? (
                    <>Brought{r.liveComboId && <> (<Link to={`/admin/combos/${r.liveComboId}`} className="underline">open it</Link>)</>}</>
                  ) : (
                    <>Not brought. {r.message ?? ""}</>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {loading && <p className="admin-muted">Loading…</p>}
        {!loading && !error && rows.length === 0 && <p className="admin-muted">No combos on the test shop.</p>}

        {!loading && rows.length > 0 && (
          <>
            {ready.length > 0 && (
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, marginBottom: 8 }}>
                <input type="checkbox" checked={allPicked} onChange={toggleAll} />
                Select all ready
              </label>
            )}
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, maxHeight: 420, overflowY: "auto" }}>
              {rows.map((r) => (
                <li key={r.testId} data-testid="from-test-row" className="admin-panel" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 10 }}>
                  <div style={{ width: 22, paddingTop: 16 }}>
                    {r.status === "READY" && (
                      <input type="checkbox" aria-label={`Bring ${r.name}`} checked={picked.has(r.testId)} onChange={() => toggle(r.testId)} />
                    )}
                  </div>
                  {r.pictureUrl ? (
                    <img src={r.pictureUrl} alt="" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 6, flexShrink: 0 }} />
                  ) : (
                    <div className="admin-muted" style={{ width: 56, height: 56, borderRadius: 6, background: "rgba(0,0,0,0.05)", fontSize: 10, display: "grid", placeItems: "center", flexShrink: 0 }}>No picture</div>
                  )}
                  <div style={{ flex: 1, fontSize: 13 }}>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    {r.status === "READY" && <span className="admin-badge admin-badge-ok">Ready to bring</span>}
                    {r.status === "MISSING" && (
                      <>
                        <span className="admin-badge admin-badge-muted">Cannot bring yet</span>
                        {r.missing.length > 0 && (
                          <ul className="admin-muted" style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                            {r.missing.map((m) => <li key={m}>{m}</li>)}
                          </ul>
                        )}
                      </>
                    )}
                    {r.status === "ALREADY_MOVED" && (
                      <>
                        <span className="admin-badge admin-badge-muted">Already here</span>
                        {r.liveComboId && <> <Link to={`/admin/combos/${r.liveComboId}`} className="underline">Open the live combo</Link></>}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
              <button type="button" className="admin-btn admin-btn-primary" disabled={picked.size === 0 || bringing} onClick={() => void bring()}>
                {bringing ? "Bringing…" : `Bring ${picked.size} ${picked.size === 1 ? "combo" : "combos"}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
