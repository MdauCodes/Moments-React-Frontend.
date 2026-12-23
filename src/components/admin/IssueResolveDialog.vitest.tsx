import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/adminResources", () => ({ adminResources: { resolutionReceipts: { pdf: vi.fn() } } }));

import { IssueResolveDialog } from "@/components/admin/IssueResolveDialog";

const items = [{ id: "i1", orderItemId: "o1", name: "Cup", size: "12oz", quantityBought: 5, quantity: 2, unitPaid: 100 }];
afterEach(() => cleanup());

function setup(resolve = vi.fn()) {
  render(<IssueResolveDialog title="Resolve" items={items} resolve={resolve} onResolved={vi.fn()} onClose={vi.fn()} />);
  return resolve;
}

describe("resolve dialog", () => {
  it("needs an outcome for every item", () => {
    const resolve = setup();
    fireEvent.click(screen.getByText("Resolve", { selector: "button" }));
    expect(screen.getByRole("alert").textContent).toContain("Choose what to do for Cup");
    expect(resolve).not.toHaveBeenCalled();
  });
  it("prefills credit with unit paid times quantity and blocks going above or to 0", () => {
    const resolve = setup();
    fireEvent.click(screen.getByLabelText("Store credit for Cup"));
    const input = screen.getByLabelText("Credit amount for Cup") as HTMLInputElement;
    expect(input.value).toBe("200");
    fireEvent.change(input, { target: { value: "250" } });
    fireEvent.click(screen.getByText("Resolve", { selector: "button" }));
    expect(screen.getByRole("alert").textContent).toContain("cannot be more than 200");
    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.click(screen.getByText("Resolve", { selector: "button" }));
    expect(screen.getByRole("alert").textContent).toContain("more than 0");
    expect(resolve).not.toHaveBeenCalled();
  });
  it("sends a lowered credit and shows the receipt and code", async () => {
    const resolve = vi.fn().mockResolvedValue({
      resolutionReceipt: { id: "r1", number: "RR-2026-12-0001", creditTotal: 150, creditCode: "CR-ABCD2345", createdAt: "2026-12-18T10:00:00Z" },
    });
    setup(resolve);
    fireEvent.click(screen.getByLabelText("Store credit for Cup"));
    fireEvent.change(screen.getByLabelText("Credit amount for Cup"), { target: { value: "150" } });
    fireEvent.click(screen.getByText("Resolve", { selector: "button" }));
    await waitFor(() => expect(resolve).toHaveBeenCalledWith({ items: [{ issueItemId: "i1", outcome: "STORE_CREDIT", creditAmount: 150 }] }));
    await screen.findByText("RR-2026-12-0001");
    expect(screen.getByText("CR-ABCD2345")).toBeTruthy();
    expect(screen.getByText("Download receipt")).toBeTruthy();
  });
  it("shows the store's message for a 409 or a store credit refusal", async () => {
    const resolve = vi.fn().mockRejectedValue(Object.assign(new Error("This order is unpaid, so store credit can't be given."), { status: 409 }));
    setup(resolve);
    fireEvent.click(screen.getByLabelText("Replacement for Cup"));
    fireEvent.click(screen.getByText("Resolve", { selector: "button" }));
    await screen.findByText("This order is unpaid, so store credit can't be given.");
  });
  it("explains a 409 with no message in plain words", async () => {
    const resolve = vi.fn().mockRejectedValue(Object.assign(new Error("Something went wrong, try again"), { status: 409 }));
    setup(resolve);
    fireEvent.click(screen.getByLabelText("Replacement for Cup"));
    fireEvent.click(screen.getByText("Resolve", { selector: "button" }));
    await screen.findByText(/already settled/);
  });
  it("shows a 400 message from the store", async () => {
    const resolve = vi.fn().mockRejectedValue(Object.assign(new Error("Credit is more than the customer paid."), { status: 400 }));
    setup(resolve);
    fireEvent.click(screen.getByLabelText("No action for Cup"));
    fireEvent.click(screen.getByText("Resolve", { selector: "button" }));
    await screen.findByText("Credit is more than the customer paid.");
  });
});
