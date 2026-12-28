import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Section, Row } from "@/components/admin/AdminSectionUi";
import { GenericNextActionButton } from "@/components/admin/GenericNextActionButton";
import { formatDate } from "@/components/admin/commerceUi";
import { reportAdminError } from "@/lib/adminErrorToast";
import { getOrder } from "@/services/commerceApi";
import { chuiApi, type ChuiLocker, type ChuiOrderPanel, type ChuiParcel, type ChuiParcelState, type ChuiSize } from "@/services/chuiApi";
import type { OrderRecord } from "@/services/commerceMock";

const SIZES: { value: ChuiSize; label: string }[] = [
  { value: "S", label: "Small" },
  { value: "M", label: "Medium" },
  { value: "L", label: "Large" },
];
const PARCEL_OUT: ChuiParcelState[] = ["BOOKED", "ON_THE_WAY", "IN_LOCKER", "COMING_BACK"];
const FINISHED = ["DELIVERED", "CANCELLED", "REFUNDED"];
const sizeName = (s: string | null | undefined) => SIZES.find((x) => x.value === s)?.label ?? s ?? "Not set";
const when = (d: string | null | undefined) => (d ? formatDate(d) : "Not yet");

const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
const warning = "mb-2 rounded-md border border-dashed bg-destructive/10 px-3 py-2 text-xs text-destructive";

/**
 * The locker actions add a line to the order's staff notes. The notes box must take it in, or the next status change
 * would send the old notes back over it. What staff have typed and not saved is kept.
 */
export function keepServerNotes(draft: string, before: OrderRecord | undefined, after: OrderRecord): string {
  if (after.fulfillmentType !== "CHUI_LOCKER" && before?.fulfillmentType !== "CHUI_LOCKER") return draft;
  const old = before?.staffNotes ?? before?.notes ?? "";
  const next = after.staffNotes ?? after.notes ?? "";
  if (draft === old) return next;
  if (draft === next || next === old || !next.startsWith(old)) return draft;
  return `${draft}\n${next.slice(old.length).replace(/^\n/, "")}`;
}

export function ChuiLockerPanel({
  order,
  onOrderUpdated,
  hideNextAction,
}: {
  order: OrderRecord;
  onOrderUpdated: (order: OrderRecord) => void;
  onClose: () => void;
  /** The order page has its own next-step button. */
  hideNextAction?: boolean;
}) {
  const [panel, setPanel] = useState<ChuiOrderPanel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [size, setSize] = useState<ChuiSize | "">("");
  const [confirming, setConfirming] = useState(false);
  // Only the latest answer is kept, so a slow load cannot overwrite the result of an action.
  const gen = useRef(0);

  const load = useCallback(async () => {
    const g = ++gen.current;
    try {
      const p = await chuiApi.panel(order.id);
      if (g === gen.current) {
        setPanel(p);
        setLoadError(null);
      }
    } catch (err) {
      if (g === gen.current) setLoadError(err instanceof Error ? err.message : "Could not load the parcel");
    }
  }, [order.id]);

  useEffect(() => {
    setSize("");
    setConfirming(false);
  }, [order.id]);

  useEffect(() => {
    void load();
  }, [load, order.statusV2]);

  async function refreshOrder() {
    try {
      const res = await getOrder(order.id);
      if (res.order) onOrderUpdated(res.order);
    } catch {
      // The action's own message has already been shown.
    }
  }

  /** Runs one action, shows what the server said, then re-reads the parcel and the order. */
  async function act(name: string, run: () => Promise<ChuiOrderPanel | void>, done?: string) {
    if (busy) return;
    setBusy(name);
    try {
      const next = await run();
      if (next) {
        gen.current++;
        setPanel(next);
      } else {
        await load();
      }
      if (done) toast.success(done);
    } catch (err) {
      reportAdminError(err, "Parcel locker");
      await load();
    } finally {
      await refreshOrder();
      setBusy(null);
      setConfirming(false);
    }
  }

  async function book(chosen: ChuiSize) {
    await act("book", async () => {
      const next = await chuiApi.book(order.id, chosen);
      setSize("");
      const p = next.parcels[0];
      if (p?.answerMissing) toast.error("Chui did not answer. Check with Chui.");
      else if (p?.state === "REFUSED") toast.error(p.lastError ?? "Chui refused the booking");
      else toast.success("Parcel booked");
      return next;
    });
  }

  /** Only asks. It never books, so nothing is charged. */
  async function askChui() {
    await act("check", async () => {
      const next = await chuiApi.check(order.id);
      if (next.parcels[0]?.answerMissing) toast.message("Chui has no parcel for this order.");
      else toast.success("Chui has the parcel");
      return next;
    });
  }

  async function settle(outcome: ChuiParcelState, note: string) {
    await act("settle", async () => {
      const next = await chuiApi.settle(order.id, outcome, note);
      if (next.parcels[0]?.state === outcome) toast.success("Saved");
      else toast.message("Chui does have this parcel, so it is kept.");
      return next;
    });
  }

  function printLabel() {
    // Opened before the request, or the browser blocks the new tab.
    const tab = window.open("", "_blank");
    void (async () => {
      setBusy("label");
      try {
        const url = URL.createObjectURL(await chuiApi.label(order.id));
        if (tab) tab.location.href = url;
        else window.open(url, "_blank", "noopener");
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch (err) {
        tab?.close();
        reportAdminError(err, "Failed to print the label");
      } finally {
        setBusy(null);
      }
    })();
  }

  const spin = (name: string) => busy === name && <Loader2 size={14} className="mr-1 animate-spin inline" />;
  const next = !hideNextAction && <GenericNextActionButton order={order} onOrderUpdated={onOrderUpdated} />;

  if (!panel) {
    return (
      <>
        <Section title="Parcel locker">
          {loadError ? (
            <>
              <div className={warning}>{loadError}</div>
              <button type="button" className="admin-btn admin-btn-ghost" onClick={() => void load()}>Try again</button>
            </>
          ) : (
            <div className="text-sm text-muted-foreground">Loading…</div>
          )}
        </Section>
        {next}
      </>
    );
  }

  const parcel: ChuiParcel | undefined = panel.parcels[0];
  const open = !FINISHED.includes(order.status);
  const gone = parcel?.state === "RETURNED" || parcel?.state === "LOST";
  const noParcelOut = !parcel || parcel.state === "REFUSED" || gone;
  const waiting = parcel?.state === "BOOKING";
  const canBook = open && !waiting && (gone || ((!parcel || parcel.state === "REFUSED") && order.statusV2 === "READY_TO_BOOK"));
  const booked = !!parcel?.chuiNumber && !waiting && parcel.state !== "REFUSED";

  return (
    <>
      <Section title="Parcel locker">
        <Row label="Locker" value={panel.lockerName ?? "Not chosen"} />
        {panel.lockerAddress && <Row label="Address" value={panel.lockerAddress} />}
        {!panel.lockerOpen && (
          <div className={warning}>This locker is not in Chui's open list. Call the customer and choose another one.</div>
        )}
        {panel.system === "PRETEND" && <div className="text-xs font-semibold text-amber-700">Practice mode: pretend Chui</div>}
        {panel.system === "TEST" && <div className="text-xs font-semibold text-amber-700">Chui test system</div>}
        {panel.system == null && <div className={warning}>Chui is not set up yet</div>}

        {parcel && (
          <div className="border-t pt-2">
            <Row label="State" value={parcel.stateLabel} bold />
            <Row label="Our number" value={parcel.ourNumber} />
            <Row label="Chui number" value={<span className="break-all">{parcel.chuiNumber ?? "None yet"}</span>} />
            <Row label="Size" value={sizeName(parcel.size)} />
            <Row label="Booked" value={parcel.bookedAt ? `${when(parcel.bookedAt)}${parcel.bookedBy ? ` by ${parcel.bookedBy}` : ""}` : "Not yet"} />
            {parcel.inLockerSince && <Row label="In locker since" value={when(parcel.inLockerSince)} />}
            {parcel.heldUntil && <Row label="Chui holds it until" value={when(parcel.heldUntil)} />}
            <Row label="Last checked" value={when(parcel.lastCheckedAt)} />
            {parcel.needsCheck && <div className={warning}>Please check this parcel. Something about it does not look right.</div>}
            {parcel.lastError && !parcel.answerMissing && <div className={warning}>{parcel.lastError}</div>}
          </div>
        )}

        {waiting && !parcel.answerMissing && (
          <button type="button" className="admin-btn admin-btn-ghost" disabled={!!busy} onClick={() => void load()}>
            Look again
          </button>
        )}

        {parcel?.answerMissing && (
          <div className="border-t pt-2">
            <div className={warning}>{parcel.lastError ?? "Chui did not answer. We do not know yet if the parcel was booked."}</div>
            {!confirming ? (
              <div className="flex gap-2">
                <button type="button" className="admin-btn admin-btn-primary" disabled={!!busy} onClick={() => void askChui()}>
                  {spin("check")}Check with Chui
                </button>
                {open && parcel.size && (
                  <button type="button" className="admin-btn admin-btn-ghost" disabled={!!busy} onClick={() => setConfirming(true)}>
                    Book it again
                  </button>
                )}
              </div>
            ) : (
              <div>
                <p className="mb-2 text-xs">
                  Chui is asked first, and a parcel it already has is kept. If it has none, one is booked now. Chui charges for every parcel booked.
                </p>
                <div className="flex gap-2">
                  <button type="button" className="admin-btn admin-btn-primary" disabled={!!busy} onClick={() => void book(parcel.size!)}>
                    {spin("book")}Yes, book it
                  </button>
                  <button type="button" className="admin-btn admin-btn-ghost" disabled={!!busy} onClick={() => setConfirming(false)}>
                    Not now
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {canBook && (
          <div className="border-t pt-2">
            <label className="mb-1 block text-xs text-muted-foreground" htmlFor="chui-size">Parcel size</label>
            <select
              id="chui-size"
              className={field}
              value={size}
              disabled={!!busy}
              onChange={(e) => {
                setSize(e.target.value as ChuiSize | "");
                setConfirming(false);
              }}
            >
              <option value="">Choose a size</option>
              {SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            {confirming && size ? (
              <div className="mt-2">
                <p className="mb-2 text-xs">Chui charges for every parcel booked, and a booking cannot be cancelled here.</p>
                <div className="flex gap-2">
                  <button type="button" className="admin-btn admin-btn-primary" disabled={!!busy} onClick={() => void book(size)}>
                    {spin("book")}Yes, book it
                  </button>
                  <button type="button" className="admin-btn admin-btn-ghost" disabled={!!busy} onClick={() => setConfirming(false)}>
                    Not now
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="admin-btn admin-btn-primary mt-2" disabled={!!busy || !size} onClick={() => setConfirming(true)}>
                Book parcel with Chui
              </button>
            )}
          </div>
        )}

        {booked && (
          <div className="flex flex-wrap gap-2 border-t pt-2">
            <button type="button" className="admin-btn admin-btn-ghost" disabled={!!busy} onClick={printLabel}>
              {spin("label")}Print label
            </button>
            <button type="button" className="admin-btn admin-btn-ghost" disabled={!!busy} onClick={() => void act("check", () => chuiApi.check(order.id), "Checked with Chui")}>
              {spin("check")}Check now
            </button>
          </div>
        )}

        {panel.parcels.length > 1 && (
          <details className="pt-2 text-xs">
            <summary className="cursor-pointer text-muted-foreground">Older parcels ({panel.parcels.length - 1})</summary>
            {panel.parcels.slice(1).map((p) => (
              <div key={p.id} className="py-1">{p.ourNumber}: {p.stateLabel}, {sizeName(p.size)}</div>
            ))}
          </details>
        )}
        {parcel && parcel.history.length > 0 && (
          <details className="pt-2 text-xs">
            <summary className="cursor-pointer text-muted-foreground">History</summary>
            {parcel.history.map((h, i) => <div key={i} className="py-0.5 font-mono">{h.code} {h.at ? formatDate(h.at) : ""}</div>)}
          </details>
        )}

        {parcel && (PARCEL_OUT.includes(parcel.state) || parcel.answerMissing) && (
          <SettleByHand
            key={parcel.id + parcel.state}
            answerMissing={parcel.answerMissing}
            busy={!!busy}
            onSave={(outcome, note) => void settle(outcome, note)}
          />
        )}

        {open && noParcelOut && (
          <OtherWays
            currentLocker={panel.lockerCode}
            busy={!!busy}
            onLocker={(code) => void act("locker", () => chuiApi.changeLocker(order.id, code), "Locker changed")}
            onMove={(to, address) => void act("move", () => chuiApi.move(order.id, to, address), "Delivery changed")}
          />
        )}
      </Section>
      {next}
    </>
  );
}

function SettleByHand({
  answerMissing,
  busy,
  onSave,
}: {
  answerMissing: boolean;
  busy: boolean;
  onSave: (outcome: ChuiParcelState, note: string) => void;
}) {
  const [outcome, setOutcome] = useState<ChuiParcelState | "">("");
  const [note, setNote] = useState("");
  const options: [ChuiParcelState, string][] = answerMissing
    ? [["REFUSED", "No parcel was made"]]
    : [["COLLECTED", "Collected"], ["RETURNED", "Returned to us"], ["LOST", "Lost or destroyed"]];
  return (
    <details className="pt-2 text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground">Something else happened</summary>
      <div className="mt-2 space-y-2">
        <select aria-label="What happened" className={field} value={outcome} onChange={(e) => setOutcome(e.target.value as ChuiParcelState | "")}>
          <option value="">Choose what happened</option>
          {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
        <textarea aria-label="How you know this" className={field} placeholder="How do you know this?" value={note} onChange={(e) => setNote(e.target.value)} />
        <button
          type="button"
          className="admin-btn admin-btn-ghost"
          disabled={busy || !outcome || !note.trim()}
          onClick={() => {
            if (outcome && window.confirm("Save this by hand? Only do this if you have checked it.")) onSave(outcome, note.trim());
          }}
        >
          Save
        </button>
      </div>
    </details>
  );
}

function OtherWays({
  currentLocker,
  busy,
  onLocker,
  onMove,
}: {
  currentLocker: string | null | undefined;
  busy: boolean;
  onLocker: (code: string) => void;
  onMove: (to: "PICKUP" | "MANUAL_DELIVERY", address?: string) => void;
}) {
  const [lockers, setLockers] = useState<ChuiLocker[] | null>(null);
  const [code, setCode] = useState("");
  const [to, setTo] = useState<"PICKUP" | "MANUAL_DELIVERY" | "">("");
  const [address, setAddress] = useState("");

  function loadLockers() {
    if (lockers) return;
    chuiApi.lockers().then(setLockers).catch((err) => reportAdminError(err, "Failed to load lockers"));
  }

  return (
    <div className="space-y-2 pt-2 text-sm">
      <details onToggle={(e) => { if (e.currentTarget.open) loadLockers(); }}>
        <summary className="cursor-pointer text-xs text-muted-foreground">Change locker</summary>
        <div className="mt-2 space-y-2">
          <select aria-label="New locker" className={field} value={code} onChange={(e) => setCode(e.target.value)}>
            <option value="">{lockers ? "Choose a locker" : "Loading…"}</option>
            {lockers?.filter((l) => l.code !== currentLocker).map((l) => (
              <option key={l.code} value={l.code}>{l.name}{l.city ? `, ${l.city}` : ""}</option>
            ))}
          </select>
          <button type="button" className="admin-btn admin-btn-ghost" disabled={busy || !code} onClick={() => onLocker(code)}>
            Change locker
          </button>
        </div>
      </details>
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">Send another way</summary>
        <div className="mt-2 space-y-2">
          <select aria-label="Send another way" className={field} value={to} onChange={(e) => setTo(e.target.value as typeof to)}>
            <option value="">Choose how</option>
            <option value="PICKUP">Customer picks it up</option>
            <option value="MANUAL_DELIVERY">Send by courier</option>
          </select>
          {to === "MANUAL_DELIVERY" && (
            <input aria-label="Delivery address" className={field} placeholder="Delivery address" maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)} />
          )}
          <button
            type="button"
            className="admin-btn admin-btn-ghost"
            disabled={busy || !to || (to === "MANUAL_DELIVERY" && !address.trim())}
            onClick={() => {
              if (to && window.confirm("Move this order off the parcel locker? Sort out any difference in the fee with the customer.")) {
                onMove(to, to === "MANUAL_DELIVERY" ? address.trim() : undefined);
              }
            }}
          >
            Send another way
          </button>
        </div>
      </details>
    </div>
  );
}
