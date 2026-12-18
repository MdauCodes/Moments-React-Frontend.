import { beforeAll, describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { getTermsContent } from "@/routes/terms";

beforeAll(() => {
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
  };
});

describe("terms page returns section", () => {
  it("says 14 days and promises no refund", () => {
    const c = getTermsContent();
    const { container } = render(<MemoryRouter><div>{c.sections.map((s) => <div key={s.id}>{s.body}</div>)}</div></MemoryRouter>);
    const t = (container.textContent ?? "").replace(/\s+/g, " ");
    expect(t).toContain("within 14 days of delivery");
    expect(t).toContain("Money paid is not refundable");
    expect(t).not.toMatch(/replace or refund/i);
    expect(t).not.toMatch(/within 7 days/i);
  });
});

describe("refund and returns page", () => {
  it("says 14 days, no money refunded, credit keeps a balance for 12 months", async () => {
    const { getRefundsContent } = await import("@/routes/refunds");
    const c = getRefundsContent();
    const { container } = render(<MemoryRouter><div>{c.intro}{c.sections.map((s) => <div key={s.id}>{s.body}</div>)}</div></MemoryRouter>);
    const t = (container.textContent ?? "").replace(/\s+/g, " ");
    expect(t).toContain("14 days");
    expect(t).toContain("money paid is not refundable");
    expect(t).toContain("12 months");
    expect(t).toMatch(/rest stays on the code/);
    expect(t).not.toMatch(/180 days|one-time code|cash refund/i);
  });
});
