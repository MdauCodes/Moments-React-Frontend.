import { expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ json: vi.fn() }));
vi.mock("@/services/adminApi", async (orig) => ({
  ...(await orig<typeof import("@/services/adminApi")>()),
  adminFetch: async () => new Response(JSON.stringify(m.json())),
  adminJson: async () => m.json(),
}));
import { getOrder } from "@/services/commerceApi";

it("keeps the TumaBoda booking facts of a staff order", async () => {
  const booking = { orderId: "o", orderReference: "R", bookedTries: 2, chargedTwice: true };
  m.json.mockReturnValue({ id: "o", reference: "R", items: [], tumabodaBooking: booking });
  expect((await getOrder("o")).order?.tumabodaBooking).toEqual(booking);
});
