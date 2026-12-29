// The locker list answer, the order sent for a locker, and the areas worked out from positions.
import { afterEach, expect, it, vi } from "vitest";
import { hoursText, readLockerOffer } from "@/services/chuiLockersApi";
import { orderStore } from "@/services/orderStore";
import { LockerRefusedError } from "@/lib/lockerClosedError";
import { areaOf, hoursWords } from "@/lib/lockerAreas";

afterEach(() => vi.unstubAllGlobals());

const lockers = [{ code: "K1", name: "A", address: "B", city: "C", latitude: null, longitude: 36.8, openingHours: null }];

it("reads the list wrapped or bare, and never turns a missing fee or position into zero", () => {
  expect(readLockerOffer({ offered: true, fee: 249, lockers })?.fee).toBe(249);
  expect(readLockerOffer({ success: true, data: { offered: true, fee: "249", lockers } })?.lockers[0].latitude).toBeNull();
  expect(readLockerOffer({ offered: true, fee: null, lockers })).toBeNull();
  expect(readLockerOffer({ offered: false, fee: 249, lockers })).toBeNull();
});

const order = {
  items: [], customer: { name: "T", email: "a@example.com", phone: "+254712345678", address: "", city: "", county: "" },
  shippingFee: 249, paymentMethod: "MPESA" as const, fulfillmentType: "CHUI_LOCKER" as const, chuiLockerCode: "K1",
};

it.each(["LOCKER_CLOSED", "LOCKERS_UNAVAILABLE"])("sends the locker code and reports %s at creation and at payment", async (code) => {
  const fetcher = vi.fn(async (_url: unknown, _init?: RequestInit) =>
    new Response(JSON.stringify({ error: "Conflict", code, message: "Refused" }), { status: 409 }));
  vi.stubGlobal("fetch", fetcher);
  const refused = await orderStore.placeOrder(order).catch((e) => e);
  expect(refused).toBeInstanceOf(LockerRefusedError);
  expect(refused.reason).toBe(code);
  expect(await orderStore.startMpesaStk("o", "+254712345678")).toMatchObject({ success: false, errorCode: code });
  const body = JSON.parse(String(fetcher.mock.calls[0][1]!.body));
  expect(body).toMatchObject({ fulfillmentType: "CHUI_LOCKER", chuiLockerCode: "K1" });
  expect(body.dropoffLat).toBeUndefined();
});

it("gives a locker the nearest known area and words its hours", () => {
  expect(areaOf({ lat: -1.1487, lon: 36.963 })).toBe("Ruiru");
  expect(hoursWords("Open 24/7")).toBe("Listed as open 24 hours");
  expect(hoursWords("8am - 8pm")).toBe("Listed hours: 8am - 8pm");
  expect(hoursWords("{broken")).toBe("Opening hours not given");
  expect(hoursWords("")).toBe("Opening hours not given");
});

it("reads hours in the form Chui really sends them, day by day", () => {
  const week = (h: string, sunday = h) => ({ Friday: h, Monday: h, Sunday: sunday, Tuesday: h, Saturday: h, Thursday: h, Wednesday: h });
  expect(hoursWords(hoursText(week("00:00-24:00")))).toBe("Listed as open 24 hours");
  expect(hoursWords(hoursText(week("NaN:NaN-NaN:NaN")))).toBe("Opening hours not given");
  expect(hoursWords(hoursText(week("08:00-20:00", "10:00-16:00")))).toBe("Listed hours: Monday to Saturday 08:00-20:00, Sunday 10:00-16:00");
  expect(hoursWords(hoursText({ Monday: "08:00-20:00" }))).toBe("Opening hours not given");
  expect(hoursText(null)).toBe("");
});
