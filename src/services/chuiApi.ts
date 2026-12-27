// Staff endpoints for Chui parcel lockers (AdminChuiController and AdminChuiTestController).
import { adminFetch, adminJson, ApiError } from "@/services/adminApi";

export type ChuiSystem = "LIVE" | "TEST" | "PRETEND";

export type ChuiParcelState =
  | "BOOKING" | "REFUSED" | "BOOKED" | "ON_THE_WAY" | "IN_LOCKER"
  | "COLLECTED" | "COMING_BACK" | "RETURNED" | "LOST";

export type ChuiSize = "S" | "M" | "L";

export interface ChuiParcel {
  id: string;
  orderId: string;
  ourNumber: string;
  chuiNumber?: string | null;
  attempt: number;
  system: ChuiSystem;
  size?: ChuiSize | null;
  lockerCode?: string | null;
  lockerName?: string | null;
  state: ChuiParcelState;
  stateLabel: string;
  answerMissing: boolean;
  needsCheck: boolean;
  lastError?: string | null;
  bookedAt?: string | null;
  bookedBy?: string | null;
  inLockerSince?: string | null;
  heldUntil?: string | null;
  lastCheckedAt?: string | null;
  history: { code: string; at: string | null }[];
}

/** The server leaves null fields out of its JSON. Parcels are newest first; the first one counts. */
export interface ChuiOrderPanel {
  orderId: string;
  system?: ChuiSystem | null;
  lockerCode?: string | null;
  lockerName?: string | null;
  lockerAddress?: string | null;
  lockerOpen: boolean;
  parcels: ChuiParcel[];
}

export interface ChuiSettings {
  enabled: boolean;
  feeKes?: number | null;
  offered: boolean;
  system?: ChuiSystem | null;
  openLockers: number;
  lockersUpdatedAt?: string | null;
  lockerListProblem?: string | null;
}

export interface ChuiLocker {
  code: string;
  name: string;
  addressLine?: string | null;
  city?: string | null;
  outdoor: boolean;
}

export type ChuiNextBooking = "ACCEPT" | "REFUSE" | "NO_ANSWER_CREATED" | "NO_ANSWER_NOT_CREATED";

export type ChuiTestStep =
  | "ON_THE_WAY" | "IN_LOCKER" | "TWO_DAYS_PASS" | "COLLECTED" | "NOT_COLLECTED" | "RETURNED" | "LOST";

export interface ChuiTestPage {
  available: boolean;
  nextBooking?: ChuiNextBooking | null;
  down: boolean;
  parcels: { orderReference?: string | null; parcel: ChuiParcel }[];
}

const BASE = "/api/v1/admin/chui";
const TEST = "/api/v1/admin/chui-test";

const send = <T>(method: "POST" | "PUT", path: string, body?: unknown) =>
  adminJson<T>(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

const order = (id: string) => `${BASE}/orders/${encodeURIComponent(id)}`;

export const chuiApi = {
  settings: () => adminJson<ChuiSettings>(`${BASE}/settings`),
  saveSettings: (enabled: boolean, feeKes: number | null) => send<ChuiSettings>("PUT", `${BASE}/settings`, { enabled, feeKes }),
  refreshLockers: () => send<ChuiSettings>("POST", `${BASE}/lockers/refresh`),
  lockers: () => adminJson<ChuiLocker[]>(`${BASE}/lockers`),

  panel: (orderId: string) => adminJson<ChuiOrderPanel>(order(orderId)),
  book: (orderId: string, size: ChuiSize) => send<ChuiOrderPanel>("POST", `${order(orderId)}/book`, { size }),
  check: (orderId: string) => send<ChuiOrderPanel>("POST", `${order(orderId)}/check`),
  settle: (orderId: string, outcome: ChuiParcelState, note: string) =>
    send<ChuiOrderPanel>("POST", `${order(orderId)}/settle`, { outcome, note }),
  changeLocker: (orderId: string, lockerCode: string) => send<ChuiOrderPanel>("POST", `${order(orderId)}/locker`, { lockerCode }),
  /** The server answers with an empty body, so this does not read JSON. */
  async move(orderId: string, to: "PICKUP" | "MANUAL_DELIVERY", address?: string): Promise<void> {
    const res = await adminFetch(`${order(orderId)}/move`, { method: "POST", body: JSON.stringify({ to, address }) });
    if (!res.ok) await fail(res);
  },
  async label(orderId: string): Promise<Blob> {
    const res = await adminFetch(`${order(orderId)}/label`);
    if (!res.ok) await fail(res);
    return res.blob();
  },

  testPage: () => adminJson<ChuiTestPage>(TEST),
  makeTestOrder: (lockerCode: string | null) => send<{ id: string; reference: string }>("POST", `${TEST}/orders`, { lockerCode }),
  setTestMood: (nextBooking: ChuiNextBooking, down: boolean) => send<ChuiTestPage>("PUT", `${TEST}/mood`, { nextBooking, down }),
  testStep: (parcelId: string, step: ChuiTestStep) =>
    send<ChuiTestPage>("POST", `${TEST}/parcels/${encodeURIComponent(parcelId)}/${step}`),
  testCheckNow: () => send<ChuiTestPage>("POST", `${TEST}/check-now`),
};

async function fail(res: Response): Promise<never> {
  const body = await res.json().catch(() => ({}));
  throw new ApiError({ status: res.status, message: body?.message || res.statusText, code: body?.code });
}
