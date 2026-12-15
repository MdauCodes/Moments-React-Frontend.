import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ApiError } from "@/services/adminApi";
import {
  adminProfitApi,
  type DiscountPreview,
  type ProfitChange,
  type ProfitCombo,
} from "@/services/adminProfitApi";
import { savingText } from "@/lib/comboSaving";
import {
  confirmSentence,
  describeChange,
  fmtKshPlain,
  fmtPct,
  fmtPct1,
  kshToPercent,
  kshToShare,
  lightFor,
  marginAfterPercent,
  marginBeforeDiscount,
  percentToKsh,
  shareToKsh,
} from "@/lib/comboProfit";
import { LightDot } from "./LightDot";

interface Props {
  combo: ProfitCombo;
  floorPercent: number | null;
  largestPercent: number;
  onClose: () => void;
  /** Called after a saved change or a 409, so the page reloads. */
  onChanged: () => void;
}

const parse = (s: string): number | null =>
  s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s);

export function DiscountDialog({ combo, floorPercent, largestPercent, onClose, onChanged }: Props) {
  const D = combo.discountableTotal;
  const coupons = combo.januaryCouponsValue ?? 0;
  const base = marginBeforeDiscount(combo.sellingTotal, coupons, combo.cost);
  const startKsh = percentToKsh(D, combo.percentOff);

  const [pct, setPct] = useState(String(combo.percentOff));
  const [ksh, setKsh] = useState(String(startKsh));
  const [share, setShare] = useState(() => {
    const s = kshToShare(startKsh, base);
    return s == null ? "" : String(s);
  });
  const [busy, setBusy] = useState(false);
  // The version we save against: after a conflict it moves to the store's current one.
  const [version, setVersion] = useState(combo.version);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<DiscountPreview | null>(null);
  const [changes, setChanges] = useState<ProfitChange[] | null>(null);

  useEffect(() => {
    let live = true;
    adminProfitApi
      .changes(combo.comboId)
      .then((c) => {
        if (live) setChanges(c);
      })
      .catch(() => {
        if (live) setChanges([]);
      });
    return () => {
      live = false;
    };
  }, [combo.comboId]);

  const setFromPercent = (p: number) => {
    const k = percentToKsh(D, p);
    setKsh(String(k));
    const s = kshToShare(k, base);
    setShare(s == null ? "" : String(s));
  };
  const onPct = (v: string) => {
    setPct(v);
    const n = parse(v);
    if (n != null) setFromPercent(n);
  };
  const onKsh = (v: string) => {
    setKsh(v);
    const n = parse(v);
    if (n == null) return;
    setPct(String(kshToPercent(D, n)));
    const s = kshToShare(n, base);
    setShare(s == null ? "" : String(s));
  };
  const onShare = (v: string) => {
    setShare(v);
    const n = parse(v);
    if (n == null) return;
    const k = shareToKsh(n, base);
    if (k == null) return;
    setKsh(String(k));
    setPct(String(kshToPercent(D, k)));
  };

  const p = parse(pct);
  const cap = combo.maxPercentForFloor;
  const reason = useMemo(() => {
    if (p == null || p < 0) return "Type a percent of zero or more.";
    if (p > largestPercent)
      return `Too high. The most any combo can give is ${fmtPct(largestPercent)}%.`;
    if (cap != null && p > cap)
      return `Too high. We would keep less than the lowest profit we accept. Most allowed: ${fmtPct(cap)}%.`;
    if (base != null) {
      const halfKsh = Math.floor(base / 2);
      // A combo with steps can give more than its percent: the store judges its biggest step, so the screen does too.
      // Lowering is always allowed, as in the store.
      const stepMax = combo.worstPercent > combo.percentOff ? combo.worstPercent : 0;
      const judged = Math.max(p, stepMax);
      const wantKsh = percentToKsh(D, judged);
      const raising = p > combo.percentOff + 0.005;
      if (raising && base <= 0 && judged > 0)
        return "No saving possible: we earn nothing on these products at normal prices.";
      if (raising && wantKsh > halfKsh)
        return stepMax > p
          ? `Too high. This combo's biggest step already gives ${fmtPct(stepMax)}%, more than half of what we earn on it (KSh ${halfKsh.toLocaleString("en-KE")}). Lower its steps in the combo editor first.`
          : `Too high. A saving may be at most half of what we earn on this combo (KSh ${halfKsh.toLocaleString("en-KE")}), about ${fmtPct(kshToPercent(D, halfKsh))}%.`;
    }
    return null;
  }, [p, largestPercent, cap, base, D, combo.worstPercent, combo.percentOff]);
  const unchanged = p != null && Math.abs(p - combo.percentOff) < 0.005;

  const left =
    p == null
      ? null
      : marginAfterPercent(
          { sellingTotal: combo.sellingTotal, discountableTotal: D, coupons, cost: combo.cost },
          p,
        );
  const light = lightFor(left, floorPercent);
  const discKsh = p == null ? 0 : percentToKsh(D, p);
  const customers =
    p == null
      ? null
      : savingText({ price: combo.sellingTotal - discKsh, saving: discKsh, percent: p });

  async function save() {
    if (p == null || reason) return;
    setBusy(true);
    setError(null);
    try {
      const pv = await adminProfitApi.previewDiscount(combo.comboId, p);
      if (pv.allowed) setPreview(pv);
      else setError(pv.reason ?? "The store does not allow this discount.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check the new discount");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview || busy) return;
    setBusy(true);
    setError(null);
    try {
      await adminProfitApi.saveDiscount(combo.comboId, preview.after.percentOff, version);
      setPreview(null);
      onChanged();
      onClose();
    } catch (e) {
      setPreview(null);
      if (e instanceof ApiError && e.status === 409) {
        // Take the combo's current version, so a second try can go through.
        try {
          const fresh = (await adminProfitApi.overview()).combos.find((c) => c.comboId === combo.comboId);
          if (!fresh) throw new Error("gone");
          setVersion(fresh.version);
          setError(
            "Someone else changed this combo while you were looking. The screen has been reloaded, please check and try again.",
          );
        } catch {
          setError(
            "Someone else changed this combo, and we could not reload it. Please close this and open it again.",
          );
        }
        onChanged();
      } else {
        setError(e instanceof Error ? e.message : "Could not save the discount");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Dialog
        open
        onOpenChange={(o) => {
          if (!o) onClose();
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit discount: {combo.name}</DialogTitle>
            <DialogDescription>Change any one box and the other two follow.</DialogDescription>
          </DialogHeader>

          <div
            style={{
              display: "grid",
              gap: 10,
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
            }}
          >
            <label style={{ fontSize: 13 }}>
              % of price
              <input
                className="admin-input"
                type="number"
                min={0}
                step="0.01"
                value={pct}
                onChange={(e) => onPct(e.target.value)}
              />
            </label>
            <label style={{ fontSize: 13 }}>
              KSh
              <input
                className="admin-input"
                type="number"
                min={0}
                step="1"
                value={ksh}
                onChange={(e) => onKsh(e.target.value)}
              />
            </label>
            <label style={{ fontSize: 13 }}>
              % of what we earn
              <input
                className="admin-input"
                type="number"
                min={0}
                step="0.01"
                value={share}
                disabled={base == null || !(base > 0)}
                onChange={(e) => onShare(e.target.value)}
              />
            </label>
          </div>

          <div style={{ fontSize: 13, display: "grid", gap: 4 }}>
            {p != null && base != null && (
              <div data-testid="split-line" style={{ fontSize: 14 }}>
                Moments gets{" "}
                <strong>KSh {Math.round(base - discKsh).toLocaleString("en-KE")}</strong>, customer
                gets <strong>KSh {Math.round(discKsh).toLocaleString("en-KE")}</strong> off
              </div>
            )}
            <div>
              Moments keeps after this saving:{" "}
              <strong>{left == null ? "not known (cost missing)" : `${fmtPct1(left)}%`}</strong>{" "}
              <LightDot light={light} />
            </div>
            <div>
              {cap != null
                ? `Most allowed: ${fmtPct(cap)}%`
                : floorPercent == null
                  ? "No profit floor yet, so no limit from it."
                  : "Most allowed: not known (cost missing)."}
            </div>
            <div>The most any combo can give: {fmtPct(largestPercent)}%</div>
            <div>
              Customers see: <strong>{customers ?? "no saving"}</strong>
            </div>
          </div>

          {reason && (
            <p role="alert" style={{ color: "#b91c1c", fontSize: 13 }}>
              {reason}
            </p>
          )}
          {error && (
            <p role="alert" style={{ color: "#b91c1c", fontSize: 13 }}>
              {error}
            </p>
          )}

          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="admin-btn admin-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="admin-btn admin-btn-primary"
              disabled={busy || !!reason || unchanged}
              onClick={() => void save()}
            >
              Save
            </button>
          </div>

          <div>
            <h4 style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>
              Changes to this combo
            </h4>
            {changes == null ? (
              <p style={{ fontSize: 12 }}>Loading.</p>
            ) : changes.length === 0 ? (
              <p style={{ fontSize: 12 }}>No changes yet.</p>
            ) : (
              <ul style={{ fontSize: 12, display: "grid", gap: 4 }}>
                {changes.map((c) => (
                  <li key={c.id}>
                    {new Date(c.at).toLocaleString()} by {c.actorName ?? "the system"}.{" "}
                    {describeChange(c.what, c.before, c.after)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!preview}
        onOpenChange={(o) => {
          if (!o) setPreview(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm the new discount</AlertDialogTitle>
            <AlertDialogDescription>
              {preview ? confirmSentence(preview.before, preview.after) : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {preview && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, fontSize: 13 }}>
              {(
                [
                  ["Now", preview.before],
                  ["After", preview.after],
                ] as const
              ).map(([title, f]) => (
                <div key={title} className="admin-panel" style={{ padding: 10 }}>
                  <strong>{title}</strong>
                  <div>
                    Discount: {fmtPct(f.percentOff)}% ({fmtKshPlain(f.discount)})
                  </div>
                  <div>Price paid: {fmtKshPlain(f.pricePaid)}</div>
                  <div>Margin: {f.marginKsh == null ? "not known" : fmtKshPlain(f.marginKsh)}</div>
                  <div>
                    Margin left:{" "}
                    {f.marginPercent == null ? "not known" : `${fmtPct1(f.marginPercent)}%`}
                  </div>
                </div>
              ))}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void confirm();
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
