import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { isStoreCreditChanged, STORE_CREDIT_CHANGED, storeCreditLine } from "@/lib/issueItems";
import { ResolutionReceipts } from "@/components/orders/ResolutionReceipts";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
afterEach(cleanup);

describe("store credit promo answer", () => {
  it("shows used and left from creditLeftAfter", () => {
    expect(storeCreditLine({ discountAmount: 800, creditBalance: 2000, creditLeftAfter: 1200 }))
      .toBe("Store credit: KES 800 used, KES 1,200 left after this order");
  });
  it("works out what is left from creditBalance alone", () => {
    expect(storeCreditLine({ discountAmount: 500, creditBalance: 500 }))
      .toBe("Store credit: KES 500 used, KES 0 left after this order");
  });
  it("is null for an ordinary promo code", () => {
    expect(storeCreditLine({ discountAmount: 300 })).toBeNull();
  });
  it("spots the balance changed refusal", () => {
    expect(isStoreCreditChanged(STORE_CREDIT_CHANGED)).toBe(true);
    expect(isStoreCreditChanged("Checkout failed (500)")).toBe(false);
  });
});

describe("resolution receipts list", () => {
  it("shows the code, balance and expiry", () => {
    render(
      <ResolutionReceipts
        receipts={[{ id: "r1", number: "RR-2026-12-0001", createdAt: "2026-12-18T10:00:00Z", creditTotal: 1500, creditCode: "CR-ABCD2345", creditExpiresAt: "2027-12-18T10:00:00Z", creditBalance: 700 }]}
        download={vi.fn()}
      />,
    );
    expect(screen.getByText("CR-ABCD2345")).toBeTruthy();
    expect(screen.getByText("KES 700")).toBeTruthy();
    expect(screen.getByTestId("resolution-receipts").textContent).toMatch(/Balance KES 700/);
    expect(screen.getByTestId("resolution-receipts").textContent).toMatch(/valid until/);
  });
  it("leaves the balance out when the store does not send it", () => {
    render(
      <ResolutionReceipts
        receipts={[{ id: "r1", number: "RR-2026-12-0001", createdAt: "2026-12-18T10:00:00Z", creditTotal: 1500, creditCode: "CR-ABCD2345" }]}
        download={vi.fn()}
      />,
    );
    expect(screen.getByTestId("resolution-receipts").textContent).not.toMatch(/Balance/);
  });
});
