import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const m = vi.hoisted(() => ({ get: vi.fn(), admin: vi.fn() }));
vi.mock("@/services/tumaBodaSettlementService", () => ({ tumaBodaSettlementApi: { getBookings: m.get } }));

import { TumaBodaBookingFacts, TumaBodaBookingsPanel } from "./TumaBodaBookings";

const order = (ref: string, extra: object = {}) => ({
  orderId: ref, orderReference: ref, bookedTries: 1, totalExpectedCharge: 300,
  chargedTwice: false, needsCheck: false, balanceNote: null, ...extra,
});
afterEach(cleanup);
const panel = () => render(<MemoryRouter><TumaBodaBookingsPanel /></MemoryRouter>);

it("shows the balance, puts the doubtful orders first with clear words", async () => {
  m.get.mockResolvedValue({ spendable: 5000, readAt: "2026-12-29T08:00:00Z", orders: [
    order("MP-1"), order("MP-2", { chargedTwice: true }), order("MP-3", { needsCheck: true, balanceNote: "went down by KES 320" }),
  ] });
  panel();
  const rows = (await screen.findAllByTestId("booking-row")).map((r) => r.textContent!);
  expect(rows[0]).toContain("MP-2");
  expect(rows[0]).toContain("May have been charged twice");
  expect(rows[1]).toContain("TumaBoda did not answer: check with TumaBoda before booking again");
  expect(rows[1]).toContain("went down by KES 320");
  expect(rows[2]).toContain("MP-1");
  expect(document.body.textContent).toContain("5,000");
  expect(document.body.textContent).toContain("only a hint, because other bookings can happen at the same time");
});

it("says when the balance could not be read, and when the list could not be loaded", async () => {
  m.get.mockResolvedValue({ spendable: null, readAt: "2026-12-29T08:00:00Z", orders: [] });
  panel();
  expect(await screen.findByText("could not be read")).toBeTruthy();
  cleanup();
  m.get.mockRejectedValue(new Error("x"));
  panel();
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load the bookings");
});

it("order detail keeps the warning when a later answer has no booking facts, but not for another order", () => {
  const view = render(<TumaBodaBookingFacts orderId="a" booking={order("a", { chargedTwice: true })} />);
  view.rerender(<TumaBodaBookingFacts orderId="a" booking={null} />);
  expect(screen.getByText("May have been charged twice")).toBeTruthy();
  view.rerender(<TumaBodaBookingFacts orderId="b" booking={null} />);
  expect(screen.queryByTestId("tumaboda-booking")).toBeNull();
});
