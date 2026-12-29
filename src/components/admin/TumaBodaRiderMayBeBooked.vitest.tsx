import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const error = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error, success: vi.fn(), message: vi.fn() } }));
vi.mock("@/contexts/AdminAuthContext", () => ({ useAdminAuth: () => ({ hasPermission: () => true, user: null }) }));

import { TumaBodaFulfillmentPanel } from "@/components/admin/TumaBodaFulfillmentPanel";
import { reportTumaBodaBookingFailure } from "@/lib/adminErrorToast";
import type { OrderRecord } from "@/services/commerceMock";

const UNSURE = "TumaBoda did not give a clear answer to the grouped booking, so a rider may already be booked. Check on TumaBoda first.";
const panel = (reason: string) =>
  render(<TumaBodaFulfillmentPanel order={{ id: "1", reference: "T-1", status: "READY_FOR_DISPATCH", statusV2: "READY_FOR_RIDER_PICKUP",
    fulfillmentType: "TUMABODA_DELIVERY", items: [], tumabodaBookingFailureReason: reason, tumabodaAutoRetryExhausted: true } as unknown as OrderRecord}
    onOrderUpdated={() => {}} onClose={() => {}} />);
afterEach(() => { cleanup(); error.mockClear(); });

describe("when TumaBoda gave no clear answer to a grouped booking", () => {
  it("the order never says that no rider is coming", () => {
    panel(UNSURE);
    expect(screen.getByText(/may already be booked/)).toBeTruthy();
    expect(screen.queryByText(/No rider has been summoned/)).toBeNull();
    reportTumaBodaBookingFailure("T-1", UNSURE);
    expect(error.mock.calls[0][0]).toContain("Check on TumaBoda");
    expect(error.mock.calls[0][1].description).toBe(UNSURE);
  });
  it("a rider waiting for the delivery fee is not called a failed booking", () => {
    const unpaid = "The delivery fee of KES 300 is not paid yet. Book the rider once it is paid.";
    panel(unpaid);
    expect(screen.getByText(unpaid)).toBeTruthy();
    expect(screen.queryByText(/Booking failed|given up/)).toBeNull();
    reportTumaBodaBookingFailure("T-1", unpaid);
    expect(error.mock.calls[0][0]).toContain("Rider not booked yet");
    expect(error.mock.calls[0][1].description).toBe(unpaid);
  });
  it("a clear refusal still says so", () => {
    panel("Wallet is empty");
    expect(screen.getByText(/No rider has been summoned/)).toBeTruthy();
    reportTumaBodaBookingFailure("T-1", "Wallet is empty");
    expect(error.mock.calls[0][0]).toContain("booking failed");
  });
});
