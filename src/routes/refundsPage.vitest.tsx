import { beforeAll, describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { getRefundsContent } from "@/routes/refunds";
import { LegalPageLayout } from "@/components/LegalPageLayout";

beforeAll(() => {
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  };
});

function text() {
  const content = getRefundsContent();
  const { container } = render(
    <MemoryRouter>
      <LegalPageLayout {...content} />
    </MemoryRouter>,
  );
  return container.textContent ?? "";
}

describe("refunds and returns page", () => {
  it("keeps the page with a clear no-refund disclaimer at the top", () => {
    const t = text();
    expect(t).toContain("Refund & Returns Policy");
    expect(t).toContain("money paid is not refundable");
    expect(t).toContain("replacement or store credit");
    expect(t.indexOf("money paid is not refundable")).toBeLessThan(t.indexOf("When a replacement or store credit applies"));
  });
  it("makes no cash-back promise", () => {
    const t = text();
    expect(t).not.toMatch(/monetary refund/i);
    expect(t).not.toMatch(/paid back to the original payment method/i);
    expect(t).not.toMatch(/refund to your M-Pesa/i);
  });
  it("uses a 14 day window, not 7", () => {
    const t = text();
    expect(t).toContain("14 days");
    expect(t).not.toMatch(/\b7 days\b/);
  });
});
