import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ companyPhone: "0700", whatsappNumber: "254700000000" }) }));
vi.mock("@/contexts/AuthContext", () => ({ authFetch: (u: string, i: RequestInit) => (globalThis.fetch as typeof fetch)(u, i) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ComplaintForm, ComplaintSection } from "@/components/orders/ComplaintForm";

const guest = { kind: "guest" as const, email: "a@b.co", accessToken: "tok" };
const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); globalThis.fetch = fetchMock as unknown as typeof fetch; });
afterEach(() => cleanup());

const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });

describe("ComplaintForm", () => {
  it("shows the order number read only and counts characters", () => {
    render(<ComplaintForm reference="ORD-1" auth={guest} />);
    const order = screen.getByLabelText("Order number") as HTMLInputElement;
    expect(order.value).toBe("ORD-1");
    expect(order.readOnly).toBe(true);
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "hello" } });
    expect(screen.getByTestId("complaint-counter").textContent).toContain("5 / 2000");
  });

  it("rejects details that are too short and sends nothing", () => {
    render(<ComplaintForm reference="ORD-1" auth={guest} />);
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "too short" } });
    fireEvent.click(screen.getByText("Send report"));
    expect(screen.getByRole("alert").textContent).toContain("10 to 2000");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends once with guest headers, even on a double click", async () => {
    let done: (v: unknown) => void = () => {};
    fetchMock.mockReturnValue(new Promise((r) => { done = r; }));
    render(<ComplaintForm reference="ORD-1" auth={guest} />);
    fireEvent.change(screen.getByLabelText("What went wrong"), { target: { value: "DAMAGED" } });
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "The box arrived crushed" } });
    const btn = screen.getByText("Send report") as HTMLButtonElement;
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect((screen.getByRole("button", { name: /Sending/ }) as HTMLButtonElement).disabled).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/api/v1/orders/track/ORD-1/complaint");
    expect(init.headers["X-Order-Email"]).toBe("a@b.co");
    expect(init.headers["X-Order-Access-Token"]).toBe("tok");
    expect(JSON.parse(init.body)).toEqual({ reason: "DAMAGED", details: "The box arrived crushed" });
    done(json(200, {}));
    await screen.findByText("Thank you. We have your report and our team will contact you soon.");
  });

  it("shows the server message on a 429", async () => {
    fetchMock.mockResolvedValue(json(429, { message: "You have sent too many reports today." }));
    render(<ComplaintForm reference="ORD-1" auth={{ kind: "account" }} />);
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "Rider never came" } });
    fireEvent.click(screen.getByText("Send report"));
    await screen.findByText("You have sent too many reports today.");
    expect(String(fetchMock.mock.calls[0][0])).toContain("/api/v1/customer/orders/ORD-1/complaint");
  });
});

describe("ComplaintSection", () => {
  it("lists earlier reports with plain status words", async () => {
    fetchMock.mockResolvedValue(json(200, [{ id: 1, reason: "LATE", details: "Came two days late", status: "IN_PROGRESS", createdAt: "2026-12-01T10:00:00Z" }]));
    render(<ComplaintSection reference="ORD-1" auth={guest} />);
    await screen.findByText("Being looked at");
    expect(screen.getByText("Late")).toBeTruthy();
    expect(String(fetchMock.mock.calls[0][0])).toContain("/complaints");
    expect(screen.queryByText("Send report")).toBeNull();
  });
});

describe("ComplaintForm item picker", () => {
  const orderItems = [
    { id: "i1", productName: "Cup", size: "12oz", quantity: 5, claimable: 3 },
    { id: "i2", productName: "Lid", size: "", quantity: 2, claimable: 0 },
  ];

  it("asks which items for a missing item and blocks sending without one", () => {
    render(<ComplaintForm reference="ORD-1" auth={guest} orderItems={orderItems} />);
    fireEvent.change(screen.getByLabelText("What went wrong"), { target: { value: "MISSING_ITEM" } });
    expect(screen.getByTestId("issue-item-picker")).toBeTruthy();
    expect((screen.getByLabelText(/Lid/) as HTMLInputElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "The cups were missing" } });
    fireEvent.click(screen.getByText("Send report"));
    expect(screen.getByRole("alert").textContent).toContain("at least one item");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the picked items and keeps the quantity within what is left", async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    render(<ComplaintForm reference="ORD-1" auth={guest} orderItems={orderItems} />);
    fireEvent.change(screen.getByLabelText("What went wrong"), { target: { value: "DAMAGED" } });
    fireEvent.click(screen.getByLabelText(/Cup/));
    const more = screen.getByLabelText("More Cup");
    for (let i = 0; i < 6; i++) fireEvent.click(more);
    expect(screen.getByTestId("qty-i1").textContent).toBe("3");
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "The cups were crushed" } });
    fireEvent.click(screen.getByText("Send report"));
    await screen.findByText(/Thank you/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).items).toEqual([{ orderItemId: "i1", quantity: 3 }]);
  });

  it("sends no items for other reasons", async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    render(<ComplaintForm reference="ORD-1" auth={guest} orderItems={orderItems} />);
    fireEvent.change(screen.getByLabelText("What went wrong"), { target: { value: "LATE" } });
    expect(screen.queryByTestId("issue-item-picker")).toBeNull();
    fireEvent.change(screen.getByLabelText("Details"), { target: { value: "It came very late" } });
    fireEvent.click(screen.getByText("Send report"));
    await screen.findByText(/Thank you/);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ reason: "LATE", details: "It came very late" });
  });
});
