// The public list of Chui parcel lockers for checkout. Anything short of a clear "offered, with a fee and lockers"
// means lockers are not offered, and checkout shows nothing about them.
import { apiFetch } from "@/config/api";

export interface PublicLocker {
  code: string;
  name: string;
  address: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  openingHours: string;
}

export interface LockerOffer {
  fee: number;
  lockers: PublicLocker[];
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
// Number(null) is 0, which would read as a real position or a free delivery.
const num = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
/** Chui lists hours day by day: {"Monday":"00:00-24:00", ...}. Six lockers say "NaN:NaN-NaN:NaN": those count as not given. */
export function hoursText(v: unknown): string {
  if (!v || typeof v !== "object") return text(v);
  const hours = DAYS.map((d) => text((v as Record<string, unknown>)[d]));
  if (hours.some((h) => !/^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$/.test(h))) return "";
  const runs: { from: number; to: number }[] = [];
  hours.forEach((h, i) => {
    const last = runs[runs.length - 1];
    if (last && hours[last.from] === h) last.to = i;
    else runs.push({ from: i, to: i });
  });
  if (runs.length === 1) return hours[0];
  return runs.map((r) => `${DAYS[r.from]}${r.to > r.from ? " to " + DAYS[r.to] : ""} ${hours[r.from]}`).join(", ");
}

export function readLockerOffer(body: unknown): LockerOffer | null {
  const b = body as any;
  const d = b && typeof b === "object" && b.offered === undefined && b.data ? b.data : b;
  const fee = num(d?.fee);
  if (!d || d.offered !== true || fee === null || fee < 0 || !Array.isArray(d.lockers)) return null;
  const lockers: PublicLocker[] = d.lockers
    .filter((l: any) => text(l?.code) && text(l?.name))
    .map((l: any) => ({
      code: text(l.code),
      name: text(l.name),
      address: text(l.address),
      city: text(l.city),
      latitude: num(l.latitude),
      longitude: num(l.longitude),
      openingHours: hoursText(l.openingHours),
    }));
  return lockers.length ? { fee, lockers } : null;
}

export async function getLockerOffer(): Promise<LockerOffer | null> {
  try {
    const res = await apiFetch("/api/v1/chui/lockers");
    return res.ok ? readLockerOffer(await res.json()) : null;
  } catch {
    return null;
  }
}
