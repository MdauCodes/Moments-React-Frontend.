import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AdminLayout } from "@/layouts/AdminLayout";
import { useAuth } from "@/contexts/AdminAuthContext";
import { resolveStaffRole } from "@/lib/roles";
import { PERM } from "@/lib/permissions";
import { reportAdminError } from "@/lib/adminErrorToast";
import { fmtKes } from "@/lib/combos";
import { describeChange, fmtPct, fmtPct1, type Light } from "@/lib/comboProfit";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  adminProfitApi,
  type ProfitAlert,
  type ProfitChange,
  type ProfitCombo,
  type ProfitOverview,
} from "@/services/adminProfitApi";
import { LightDot } from "@/components/admin/profit/LightDot";
import { DiscountDialog } from "@/components/admin/profit/DiscountDialog";
import { MarkupSection } from "@/components/admin/profit/MarkupSection";

function useIsPhone(): boolean {
  const get = () => typeof window !== "undefined" && window.innerWidth < 768;
  const [phone, setPhone] = useState(get);
  useEffect(() => {
    const on = () => setPhone(get());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return phone;
}

const money = (n: number | null | undefined) => (n == null ? "not known" : fmtKes(n));
const percent = (n: number | null | undefined) => (n == null ? "not known" : `${fmtPct1(n)}%`);

interface Figs {
  marginKsh: number | null;
  marginPercent: number | null;
  light: Light;
}
const figsOf = (c: ProfitCombo, hidden: boolean): Figs => (hidden ? c.hidden : c);

function LosingMoney({ ksh }: { ksh: number | null }) {
  if (ksh == null || ksh >= 0) return null;
  return <div style={{ fontSize: 11, fontWeight: 600, color: "#dc2626" }}>Losing money</div>;
}

function CostMissing({ c }: { c: ProfitCombo }) {
  if (!c.costMissing) return null;
  return (
    <span className="admin-badge" style={{ fontSize: 11, color: "#b45309" }}>
      Cost missing{c.missingCostProducts.length ? `: ${c.missingCostProducts.join(", ")}` : ""}
    </span>
  );
}

function LinesTable({ c }: { c: ProfitCombo }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", fontSize: 12 }}>
        <thead>
          <tr style={{ textAlign: "left" }}>
            <th>Product</th>
            <th>Qty</th>
            <th>We pay</th>
            <th>Normal price</th>
            <th>Customer gets</th>
            <th>Customer pays</th>
            <th>Moments gets</th>
            <th>Moments gets %</th>
            <th>Profit check</th>
          </tr>
        </thead>
        <tbody>
          {c.lines.map((l, i) => (
            <tr key={`${l.productId}-${i}`} data-testid={`line-${c.comboId}-${i}`}>
              <td>
                {l.productName}
                {l.packName ? ` (${l.packName})` : ""}
                {l.noDiscountReason ? (
                  <div style={{ fontSize: 11 }}>{l.noDiscountReason}</div>
                ) : null}
              </td>
              <td>{l.quantity}</td>
              <td>{l.costMissing ? "cost missing" : money(l.cost)}</td>
              <td>{money(l.sellingTotal)}</td>
              <td>{money(l.discount)}</td>
              <td>{money(l.pricePaid)}</td>
              <td>{money(l.marginKsh)}</td>
              <td>{percent(l.marginPercent)}</td>
              <td>
                <LightDot light={l.light} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Phone: each product as a small card, so nothing is wider than the screen. */
function LinesCards({ c }: { c: ProfitCombo }) {
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {c.lines.map((l, i) => (
        <div
          key={`${l.productId}-${i}`}
          data-testid={`line-${c.comboId}-${i}`}
          style={{ borderTop: "1px solid #e5e7eb", paddingTop: 6, minWidth: 0 }}
        >
          <div style={{ fontWeight: 600, fontSize: 13, overflowWrap: "anywhere" }}>
            {l.quantity} x {l.productName}
            {l.packName ? ` (${l.packName})` : ""}
          </div>
          {l.noDiscountReason ? <div style={{ fontSize: 11 }}>{l.noDiscountReason}</div> : null}
          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 2,
              fontSize: 12,
              margin: 0,
            }}
          >
            <dt>We pay</dt>
            <dd>{l.costMissing ? "cost missing" : money(l.cost)}</dd>
            <dt>Normal price</dt>
            <dd>{money(l.sellingTotal)}</dd>
            <dt>Customer gets</dt>
            <dd>{money(l.discount)}</dd>
            <dt>Customer pays</dt>
            <dd>{money(l.pricePaid)}</dd>
            <dt>Moments gets</dt>
            <dd>
              {money(l.marginKsh)} ({percent(l.marginPercent)})
            </dd>
          </dl>
          <LightDot light={l.light} />
        </div>
      ))}
    </div>
  );
}

function EditCell({ c, onEdit }: { c: ProfitCombo; onEdit: (c: ProfitCombo) => void }) {
  if (!c.discountEditable) return <span style={{ fontSize: 12 }}>Edit in the combo editor</span>;
  return (
    <button type="button" className="admin-btn admin-btn-ghost" onClick={() => onEdit(c)}>
      Edit discount
    </button>
  );
}

function ComboPage() {
  const { user, hasPermission } = useAuth();
  const isSuper = resolveStaffRole(user) === "SUPER_ADMIN";
  const canCosts = isSuper || !!hasPermission?.(PERM.PRODUCT_MANAGE);
  const phone = useIsPhone();

  const [data, setData] = useState<ProfitOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<ProfitAlert[]>([]);
  const [changes, setChanges] = useState<ProfitChange[]>([]);
  const [afterHidden, setAfterHidden] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<ProfitCombo | null>(null);
  const [floorText, setFloorText] = useState("");
  const [deliveryText, setDeliveryText] = useState("");
  const [feeText, setFeeText] = useState("");

  const load = useCallback(async () => {
    try {
      const d = await adminProfitApi.overview();
      setData(d);
      setLoadError(null);
      setFloorText(d.settings.floorPercent == null ? "" : String(d.settings.floorPercent));
      setDeliveryText(String(d.settings.cbdDeliveryCost));
      setFeeText(String(d.settings.paymentFeePercent));
      adminProfitApi
        .alerts()
        .then(setAlerts)
        .catch(() => setAlerts([]));
      adminProfitApi
        .changes()
        .then(setChanges)
        .catch(() => setChanges([]));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load the profit figures");
      reportAdminError(e, "Failed to load combo profit");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    const list = [...(data?.combos ?? [])];
    return list.sort((a, b) => {
      const x = figsOf(a, afterHidden).marginPercent;
      const y = figsOf(b, afterHidden).marginPercent;
      if (x == null && y == null) return a.name.localeCompare(b.name);
      if (x == null) return 1;
      if (y == null) return -1;
      return x - y;
    });
  }, [data, afterHidden]);

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function saveFloor() {
    const v = floorText.trim() === "" ? null : Number(floorText);
    if (v != null && (!Number.isFinite(v) || v < 0 || v > 100)) {
      toast.error("Type a floor between 0 and 100, or leave it empty.");
      return;
    }
    try {
      const r = await adminProfitApi.setFloor(v);
      toast.success("Profit floor saved.");
      if (r.combosUnder && r.combosUnder.length)
        toast.warning(`These combos are now under the floor: ${r.combosUnder.join(", ")}`);
      await load();
    } catch (e) {
      reportAdminError(e, "Could not save the profit floor");
    }
  }

  async function saveCosts() {
    const d = Number(deliveryText),
      f = Number(feeText);
    if (!Number.isFinite(d) || d < 0 || !Number.isFinite(f) || f < 0 || f > 100) {
      toast.error("Type a delivery cost and a payment fee percent.");
      return;
    }
    try {
      await adminProfitApi.setCosts(d, f);
      toast.success("Hidden costs saved.");
      await load();
    } catch (e) {
      reportAdminError(e, "Could not save the hidden costs");
    }
  }

  async function seen(id: string) {
    try {
      await adminProfitApi.seen(id);
      await load();
    } catch (e) {
      reportAdminError(e, "Could not mark it as seen");
    }
  }

  const s = data?.settings;

  return (
    <AdminLayout title="Combo profit" onReload={load}>
      <div className="admin-page-stack">
        <section
          className="admin-panel"
          style={{ padding: 16, fontSize: 13, lineHeight: 1.6 }}
          aria-label="How to read this page"
        >
          <p style={{ fontWeight: 600, marginBottom: 4 }}>How to read this page</p>
          <p>
            <b>We pay</b>: what the products in the combo cost us. <b>Normal price</b>: what they
            cost a customer bought one by one. <b>Customer gets</b>: the combo discount.{" "}
            <b>Customer pays</b>: normal price minus the saving. <b>Moments gets</b>: customer pays
            minus we pay, our profit on one combo.
          </p>
          <p>
            A saving should never be more than half of what we earn. If a row says{" "}
            <b style={{ color: "#dc2626" }}>Losing money</b>, lower its saving with Edit discount.
          </p>
        </section>
        {loadError && !data && (
          <div className="admin-panel" role="alert" style={{ padding: 16 }}>
            {loadError}
          </div>
        )}

        {s && (
          <section className="admin-panel" style={{ padding: 16 }} aria-label="Settings">
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "end" }}>
              <div>
                <label className="admin-label" htmlFor="floor">
                  Lowest profit we accept (%)
                </label>
                {isSuper ? (
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      id="floor"
                      className="admin-input"
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={floorText}
                      onChange={(e) => setFloorText(e.target.value)}
                    />
                    <button
                      type="button"
                      className="admin-btn admin-btn-primary"
                      onClick={() => void saveFloor()}
                    >
                      Save floor
                    </button>
                  </div>
                ) : (
                  <div id="floor">
                    {s.floorPercent == null ? "Not set" : `${fmtPct(s.floorPercent)}%`}
                  </div>
                )}
              </div>
              <div>
                <label className="admin-label" htmlFor="delivery">
                  Average CBD delivery cost (KSh)
                </label>
                {canCosts ? (
                  <input
                    id="delivery"
                    className="admin-input"
                    type="number"
                    min={0}
                    value={deliveryText}
                    onChange={(e) => setDeliveryText(e.target.value)}
                  />
                ) : (
                  <div id="delivery">{money(s.cbdDeliveryCost)}</div>
                )}
              </div>
              <div>
                <label className="admin-label" htmlFor="fee">
                  Payment fee (%)
                </label>
                {canCosts ? (
                  <input
                    id="fee"
                    className="admin-input"
                    type="number"
                    min={0}
                    max={100}
                    step="0.1"
                    value={feeText}
                    onChange={(e) => setFeeText(e.target.value)}
                  />
                ) : (
                  <div id="fee">{fmtPct(s.paymentFeePercent)}%</div>
                )}
              </div>
              {canCosts && (
                <button
                  type="button"
                  className="admin-btn admin-btn-primary"
                  onClick={() => void saveCosts()}
                >
                  Save hidden costs
                </button>
              )}
              <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                <Switch
                  checked={afterHidden}
                  onCheckedChange={setAfterHidden}
                  aria-label="After hidden costs"
                />{" "}
                After hidden costs
              </label>
            </div>
            {s.floorPercent == null && (
              <p style={{ fontSize: 13, marginTop: 10 }}>
                No lowest profit set yet. Look at "Moments gets %" below, then type the lowest
                profit you accept.
              </p>
            )}
            <p style={{ fontSize: 12, marginTop: 6 }}>
              Hidden costs are delivery inside the CBD (from {fmtKes(s.freeDeliveryFrom)} spent) and
              the payment fee.
            </p>
          </section>
        )}

        {data && data.openAlerts > 0 && (
          <section
            className="admin-panel"
            role="alert"
            style={{ padding: 16, borderColor: "#f59e0b" }}
          >
            <strong>
              {data.openAlerts === 1
                ? "1 combo profit alert needs a look"
                : `${data.openAlerts} combo profit alerts need a look`}
            </strong>
            <ul style={{ marginTop: 8, display: "grid", gap: 6 }}>
              {alerts.map((a) => (
                <li
                  key={a.id}
                  style={{
                    display: "flex",
                    gap: 8,
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: 13,
                  }}
                >
                  <span>
                    {a.comboName}: saving cut from {percent(a.percentBefore)} to {percent(a.percentAfter)}, so we keep{" "}
                    {percent(a.marginAfterPercent)} (was {percent(a.marginBeforePercent)})
                    {a.floorPercent ? `, lowest allowed ${fmtPct(a.floorPercent)}%` : ""}.{" "}
                    {a.stillUnder
                      ? "Still under the lowest profit we accept."
                      : "Now within our rules (lowest profit, and a saving of at most half of what we earn)."}
                  </span>
                  <button
                    type="button"
                    className="admin-btn admin-btn-ghost"
                    onClick={() => void seen(a.id)}
                  >
                    Seen
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {data &&
          (phone ? (
            <div style={{ display: "grid", gap: 10 }}>
              {rows.map((c) => {
                const f = figsOf(c, afterHidden);
                const isOpen = open.has(c.comboId);
                return (
                  <div
                    key={c.comboId}
                    className="admin-panel"
                    style={{ padding: 12, minWidth: 0, overflowWrap: "anywhere" }}
                    data-testid={`combo-card-${c.comboId}`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggle(c.comboId)}
                      style={{ textAlign: "left", width: "100%", fontWeight: 600 }}
                    >
                      {c.name}
                      {c.familyName ? ` (${c.familyName})` : ""}
                    </button>
                    <div style={{ fontSize: 12 }}>{c.status}</div>
                    <dl
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 4,
                        fontSize: 13,
                        marginTop: 6,
                      }}
                    >
                      <dt>We pay</dt>
                      <dd>{money(c.cost)}</dd>
                      <dt>Normal price</dt>
                      <dd>{money(c.sellingTotal)}</dd>
                      <dt>Customer pays</dt>
                      <dd>{money(c.pricePaid)}</dd>
                      <dt>Moments gets</dt>
                      <dd>
                        <b>{money(f.marginKsh)}</b>
                        <LosingMoney ksh={f.marginKsh} />
                      </dd>
                      <dt>Customer gets</dt>
                      <dd>
                        <b>{money(c.discount)}</b> ({fmtPct(c.percentOff)}% off)
                      </dd>
                      <dt>Moments gets %</dt>
                      <dd>{percent(f.marginPercent)}</dd>
                    </dl>
                    <LightDot light={f.light} /> <CostMissing c={c} />
                    <div style={{ marginTop: 6 }}>
                      <EditCell c={c} onEdit={setEditing} />
                    </div>
                    {isOpen && (
                      <div style={{ marginTop: 8 }}>
                        <LinesCards c={c} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="admin-panel" style={{ padding: 8, overflowX: "auto" }}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Combo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>We pay</TableHead>
                    <TableHead>Normal price</TableHead>
                    <TableHead>Customer pays</TableHead>
                    <TableHead>Moments gets</TableHead>
                    <TableHead>Customer gets</TableHead>
                    <TableHead>Moments gets %</TableHead>
                    <TableHead>Profit check</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((c) => {
                    const f = figsOf(c, afterHidden);
                    const isOpen = open.has(c.comboId);
                    return (
                      <Fragment key={c.comboId}>
                        <TableRow data-testid={`combo-row-${c.comboId}`}>
                          <TableCell>
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() => toggle(c.comboId)}
                              style={{ textAlign: "left", fontWeight: 600 }}
                            >
                              {c.name}
                            </button>
                            {c.familyName && <div style={{ fontSize: 11 }}>{c.familyName}</div>}
                            <CostMissing c={c} />
                          </TableCell>
                          <TableCell>{c.status}</TableCell>
                          <TableCell>{money(c.cost)}</TableCell>
                          <TableCell>{money(c.sellingTotal)}</TableCell>
                          <TableCell>{money(c.pricePaid)}</TableCell>
                          <TableCell>
                            <b>{money(f.marginKsh)}</b>
                            <LosingMoney ksh={f.marginKsh} />
                          </TableCell>
                          <TableCell>
                            <b>{money(c.discount)}</b>
                            <div style={{ fontSize: 11 }}>{fmtPct(c.percentOff)}% off</div>
                          </TableCell>
                          <TableCell>{percent(f.marginPercent)}</TableCell>
                          <TableCell>
                            <LightDot light={f.light} />
                          </TableCell>
                          <TableCell>
                            <EditCell c={c} onEdit={setEditing} />
                          </TableCell>
                        </TableRow>
                        {isOpen && (
                          <TableRow>
                            <TableCell colSpan={10}>
                              <LinesTable c={c} />
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ))}

        {isSuper && <MarkupSection onChanged={load} />}

        <section className="admin-panel" style={{ padding: 16 }} aria-labelledby="log-h">
          <h3 id="log-h" style={{ fontWeight: 600 }}>
            Change log
          </h3>
          {changes.length === 0 ? (
            <p style={{ fontSize: 13 }}>No changes yet.</p>
          ) : (
            <ul style={{ fontSize: 13, display: "grid", gap: 6, marginTop: 6 }}>
              {changes.map((c) => (
                <li key={c.id}>
                  {new Date(c.at).toLocaleString()} by {c.actorName ?? "the system"}
                  {c.comboName ? ` on ${c.comboName}` : ""}.{" "}
                  {describeChange(c.what, c.before, c.after)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {editing && s && (
        <DiscountDialog
          combo={editing}
          floorPercent={s.floorPercent}
          largestPercent={s.largestPercent}
          onClose={() => setEditing(null)}
          onChanged={() => void load()}
        />
      )}
    </AdminLayout>
  );
}

export default ComboPage;
