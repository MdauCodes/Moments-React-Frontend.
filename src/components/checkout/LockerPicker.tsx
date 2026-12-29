import { useState } from "react";
import { areaOf, farWords, hoursWords, kmBetween, matchPlaces, type Place } from "@/lib/lockerAreas";
import type { PublicLocker } from "@/services/chuiLockersApi";

const FAR_KM = 15;
export const emailLooksRight = (v: string) => /^\S+@\S+\.\S+$/.test(v.trim());

const solid = "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground";
const line = "inline-flex min-h-11 items-center justify-center rounded-full border border-primary/40 bg-background px-4 text-sm font-semibold text-primary disabled:opacity-60";
const link = "min-h-11 text-sm font-semibold underline underline-offset-2";
const field = "w-full min-h-11 rounded-lg border border-border bg-background px-4 py-3 text-base text-foreground";
const warn = "rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950";

const pointOf = (l: PublicLocker) => (l.latitude === null || l.longitude === null ? null : { lat: l.latitude, lon: l.longitude });
const areaName = (l: PublicLocker) => {
  const p = pointOf(l);
  return p ? areaOf(p) : l.city || "Other";
};
const directions = (l: PublicLocker) =>
  "https://www.google.com/maps/dir/?api=1&destination="
  + (l.latitude !== null && l.longitude !== null ? `${l.latitude},${l.longitude}` : encodeURIComponent(`${l.name}, ${l.address}`));

function Directions({ locker }: { locker: PublicLocker }) {
  return (
    <a className={line} href={directions(locker)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${locker.name}`}>
      Directions
    </a>
  );
}

function Row({ locker, km, onPick }: { locker: PublicLocker; km?: number; onPick: (l: PublicLocker) => void }) {
  return (
    <li className="border-b border-border py-3 last:border-0" data-testid="locker-row">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 break-words">
          <p className="font-semibold text-foreground">{locker.name}</p>
          <p className="text-muted-foreground">{locker.address}</p>
          <p className="text-muted-foreground">{areaName(locker)} · {hoursWords(locker.openingHours)}</p>
        </div>
        {km !== undefined && <span className="shrink-0 text-xs font-semibold">{farWords(km)}</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={solid} onClick={() => onPick(locker)}>Choose this locker</button>
        <Directions locker={locker} />
      </div>
    </li>
  );
}

export interface LockerPickerProps {
  lockers: PublicLocker[];
  chosen: PublicLocker | null;
  onChoose: (code: string) => void;
  /** The locker that closed between choosing and paying: left out, and the others are listed from where it stands. */
  closed: PublicLocker | null;
  email: string;
  onEmail: (v: string) => void;
  onManual: () => void;
}

export function LockerPicker({ lockers, chosen, onChoose, closed, email, onEmail, onManual }: LockerPickerProps) {
  const [near, setNear] = useState<(Place & { mine?: boolean }) | null>(() => {
    const p = closed && pointOf(closed);
    return p ? { ...p, name: closed!.name } : null;
  });
  const [typed, setTyped] = useState("");
  const [refused, setRefused] = useState(false);
  const [locating, setLocating] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const [area, setArea] = useState<string | null>(null);
  // Latched, so the box does not vanish under the shopper's fingers as soon as the address looks complete.
  const [asked, setAsked] = useState(() => !emailLooksRight(email));
  if (!asked && !emailLooksRight(email)) setAsked(true);

  function choose(place: (Place & { mine?: boolean }) | null) {
    setNear(place);
    setTyped(place && !place.mine ? place.name : "");
    setAnyway(false);
    setArea(null);
  }

  function locate() {
    setRefused(false);
    if (!navigator.geolocation) return setRefused(true);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        choose({ name: "you", lat: pos.coords.latitude, lon: pos.coords.longitude, mine: true });
      },
      () => {
        setLocating(false);
        setRefused(true);
      },
      { timeout: 10_000 },
    );
  }

  if (chosen) {
    const p = pointOf(chosen);
    return (
      <div className="space-y-3 text-sm">
        <div className="break-words">
          <p className="font-semibold">Your locker</p>
          <h3 className="font-display text-xl text-foreground">{chosen.name}</h3>
          <p>{chosen.address}</p>
          <p className="text-muted-foreground">
            {areaName(chosen)} · {hoursWords(chosen.openingHours)}
            {near && p ? ` · about ${farWords(kmBetween(near, p))} from ${near.name}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Directions locker={chosen} />
          <button type="button" className={line} onClick={() => onChoose("")}>Change locker</button>
        </div>
        {asked && (
          <div>
            <label htmlFor="locker-email" className="mb-1 block font-semibold">Your email, needed for a locker</label>
            <input id="locker-email" type="email" className={field} value={email} autoComplete="email"
              aria-invalid={!emailLooksRight(email)} onChange={(e) => onEmail(e.target.value)} />
          </div>
        )}
        <div className="rounded-xl bg-secondary p-3">
          <p className="font-semibold">What happens next</p>
          <ol className="list-inside list-decimal">
            <li>We pack your order and hand it to Chui.</li>
            <li>You get a message when it is in the locker, with a code from Chui to open it.</li>
            <li>Please collect it within 3 days.</li>
          </ol>
        </div>
      </div>
    );
  }

  const open = lockers.filter((l) => l.code !== closed?.code);
  const matches = near && typed === near.name ? [] : matchPlaces(typed);
  const nearest = near
    ? open.flatMap((l) => { const p = pointOf(l); return p ? [{ l, k: kmBetween(near, p) }] : []; }).sort((a, b) => a.k - b.k)
    : [];
  const byArea = new Map<string, PublicLocker[]>();
  for (const l of open) byArea.set(areaName(l), [...(byArea.get(areaName(l)) ?? []), l]);

  let results;
  if (near && nearest.length && nearest[0].k > FAR_KM && !anyway) {
    results = (
      <div className={warn} role="status">
        <p className="font-semibold">No locker near {near.name} yet</p>
        <p>
          Lockers are in and around Nairobi only. The nearest is {nearest[0].l.name}, about {farWords(nearest[0].k)} away.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={solid} onClick={onManual}>Manual delivery</button>
          <button type="button" className={line} onClick={() => setAnyway(true)}>Show lockers anyway</button>
        </div>
      </div>
    );
  } else if (near && nearest.length) {
    results = (
      <div>
        <p className="text-muted-foreground">
          Nearest to {closed && near.name === closed.name ? closed.name : near.name} first. Distances are in a straight line.
        </p>
        <ul>{nearest.slice(0, 4).map(({ l, k }) => <Row key={l.code} locker={l} km={k} onPick={(x) => onChoose(x.code)} />)}</ul>
        <button type="button" className={link} onClick={() => choose(null)}>See all lockers by area</button>
      </div>
    );
  } else if (area && byArea.has(area)) {
    results = (
      <div>
        <button type="button" className={link} onClick={() => setArea(null)}>Back to all areas</button>
        <p className="font-semibold">{area}</p>
        <ul>
          {[...byArea.get(area)!].sort((a, b) => a.name.localeCompare(b.name)).map((l) => (
            <Row key={l.code} locker={l} onPick={(x) => onChoose(x.code)} />
          ))}
        </ul>
      </div>
    );
  } else {
    results = (
      <div>
        <p className="mb-2 font-semibold">Or choose by area</p>
        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
          {[...byArea.keys()].sort().map((a) => (
            <button key={a} type="button" onClick={() => setArea(a)}
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 text-left">
              <span className="font-medium">{a}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {byArea.get(a)!.length} {byArea.get(a)!.length === 1 ? "locker" : "lockers"}
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-sm">
      {closed && (
        <div className={warn} role="alert">
          <p className="font-semibold">{closed.name} has just closed. Nothing was charged.</p>
          <p>Please choose another locker. These are the nearest to it.</p>
        </div>
      )}
      <div>
        <label htmlFor="locker-near" className="mb-1 block font-semibold">Find a locker near</label>
        <input id="locker-near" type="text" autoComplete="off" className={field} placeholder="Type your area, e.g. Kilimani"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            if (!e.target.value) choose(null);
          }}
          onKeyDown={(e) => {
            // Inside the checkout form: Enter picks the first match and never submits.
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (matches[0]) choose(matches[0]);
          }} />
        {matches.length > 0 && (
          <ul className="mt-1 rounded-lg border border-border bg-background">
            {matches.map((m) => (
              <li key={m.name}>
                <button type="button" className="min-h-11 w-full px-4 text-left hover:bg-secondary" onClick={() => choose(m)}>
                  {m.name}
                </button>
              </li>
            ))}
          </ul>
        )}
        {typed.trim().length > 2 && matches.length === 0 && typed !== near?.name && (
          <p className="mt-1 text-muted-foreground">We do not know that area. Try a nearby one, or choose by area.</p>
        )}
      </div>
      <button type="button" className={line} onClick={locate} disabled={locating}>
        {locating ? "Locating…" : "Use my location"}
      </button>
      {refused && (
        <div className="rounded-xl bg-secondary p-3" role="status">
          <p className="font-semibold">We could not get your location</p>
          <p>That is fine. Type your area above, or pick it from the list below.</p>
        </div>
      )}
      {results}
    </div>
  );
}
