import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ companyPhone: "0700", whatsappNumber: "254700000000" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { RefundForm } from "@/components/RefundForm";

afterEach(() => cleanup());
const orderItems = [{ id: "i1", productName: "Cup", size: "12oz", quantity: 5, claimable: 5 }];

describe("RefundForm", () => {
  it("offers replacement and store credit only, with the one-request note", () => {
    render(<RefundForm onCancel={vi.fn()} onSubmit={vi.fn()} daysRemaining={9} orderItems={orderItems} />);
    expect(screen.getByText("Replacement")).toBeTruthy();
    expect(screen.getByText("Store credit")).toBeTruthy();
    expect(screen.queryByText("Refund")).toBeNull();
    expect(screen.getByText(/One return request per order, so include every item now/)).toBeTruthy();
  });
  it("requires an item, then sends the picks", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<RefundForm onCancel={vi.fn()} onSubmit={onSubmit} daysRemaining={9} orderItems={orderItems} />);
    fireEvent.change(screen.getByPlaceholderText(/Tell us what went wrong/), { target: { value: "Cups were crushed in the box" } });
    fireEvent.click(screen.getByText("Submit request"));
    expect(screen.getByRole("alert").textContent).toContain("at least one item");
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/Cup/));
    fireEvent.click(screen.getByText("Store credit"));
    fireEvent.click(screen.getByText("Submit request"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith("Cups were crushed in the box", "STORE_CREDIT", [{ orderItemId: "i1", quantity: 1 }]));
  });
  it("shows the store's message when it refuses", async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error("Money paid is not refundable. Choose a replacement or store credit."));
    render(<RefundForm onCancel={vi.fn()} onSubmit={onSubmit} daysRemaining={9} />);
    fireEvent.change(screen.getByPlaceholderText(/Tell us what went wrong/), { target: { value: "Cups were crushed in the box" } });
    fireEvent.click(screen.getByText("Submit request"));
    await screen.findByText(/Money paid is not refundable/);
  });
});
