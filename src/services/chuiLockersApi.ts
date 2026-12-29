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
      openingHours: text(l.openingHours),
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
