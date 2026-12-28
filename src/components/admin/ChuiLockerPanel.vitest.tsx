import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ panel: vi.fn(), book: vi.fn(), check: vi.fn(), settle: vi.fn(), changeLocker: vi.fn(), move: vi.fn(), label: vi.fn(), lockers: vi.fn() }));
vi.mock("@/services/chuiApi", () => ({ chuiApi: api }));
vi.mock("@/services/commerceApi", () => ({ getOrder: vi.fn().mockResolvedValue({ order: undefined }) }));
vi.mock("@/components/admin/GenericNextActionButton", () => ({ GenericNextActionButton: () => null }));
vi.mock("@/lib/adminErrorToast", () => ({ reportAdminError: vi.fn() }));
vi.mock("sonner", () => ({ toast: { message: vi.fn(), success: vi.fn(), error: vi.fn() } }));

import { ChuiLockerPanel } from "@/components/admin/ChuiLockerPanel";

const parcel = (over: object = {}) => ({
  id: "p1", ourNumber: "MPT-1", chuiNumber: null, size: "M", state: "BOOKED", stateLabel: "Booked", answerMissing: false,
  needsCheck: false, lastError: null, history: [], ...over,
});
const panel = (parcels: object[] = []) => ({
  orderId: "o1", system: "PRETEND", lockerCode: "L1", lockerName: "Sarit", lockerAddress: "Westlands", lockerOpen: true, parcels,
});
const order = { id: "o1", status: "READY_FOR_DISPATCH", statusV2: "READY_TO_BOOK", fulfillmentType: "CHUI_LOCKER" } as never;
const show = () => render(<ChuiLockerPanel order={order} onOrderUpdated={vi.fn()} onClose={vi.fn()} />);
const bookButton = () => screen.queryByRole("button", { name: "Book parcel with Chui" });

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe("ChuiLockerPanel", () => {
  it("needs a size and a confirm before booking", async () => {
    api.panel.mockResolvedValue(panel());
    api.book.mockResolvedValue(panel([parcel()]));
    show();
    await screen.findByText("Practice mode: pretend Chui");
    expect((bookButton() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Parcel size"), { target: { value: "L" } });
    fireEvent.click(bookButton()!);
    expect(api.book).not.toHaveBeenCalled();
    screen.getByText("Chui charges for every parcel booked, and a booking cannot be cancelled here.");
    fireEvent.click(screen.getByRole("button", { name: "Yes, book it" }));
    await waitFor(() => expect(api.book).toHaveBeenCalledWith("o1", "L"));
  });

  it("with no answer from Chui, only asks, and books again only after a confirm", async () => {
    api.panel.mockResolvedValue(panel([parcel({ state: "BOOKING", answerMissing: true, size: "S" })]));
    api.check.mockResolvedValue(panel([parcel({ state: "BOOKING", answerMissing: true, size: "S", lastError: "Chui has no parcel for this order. You can book it again." })]));
    api.book.mockResolvedValue(panel([parcel({ size: "S" })]));
    show();
    await screen.findByText("Chui did not answer. We do not know yet if the parcel was booked.");
    expect(bookButton()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Check with Chui" }));
    await screen.findByText("Chui has no parcel for this order. You can book it again.");
    await waitFor(() => expect((screen.getByRole("button", { name: "Book it again" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Book it again" }));
    expect(api.book).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Yes, book it" }));
    await waitFor(() => expect(api.book).toHaveBeenCalledWith("o1", "S"));
  });

  it("shows why Chui refused and allows booking again", async () => {
    api.panel.mockResolvedValue(panel([parcel({ state: "REFUSED", lastError: "Locker is full" })]));
    show();
    await screen.findByText("Locker is full");
    expect(bookButton()).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Print label" })).toBeNull();
  });

  it("copes with null fields left out of the server's answer", async () => {
    api.panel.mockResolvedValue({ orderId: "o1", lockerOpen: true, parcels: [] });
    show();
    await screen.findByText("Chui is not set up yet");
    screen.getByText("Not chosen");
    expect(bookButton()).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Print label" })).toBeNull();
  });

  it("shows a booked parcel whose null fields are left out", async () => {
    api.panel.mockResolvedValue({
      orderId: "o1", lockerOpen: true,
      parcels: [{ id: "p1", ourNumber: "MPT-1", chuiNumber: "C1", state: "BOOKED", stateLabel: "Booked", answerMissing: false, needsCheck: false, history: [] }],
    });
    show();
    await screen.findByRole("button", { name: "Print label" });
    screen.getByText("Not set");
    expect(screen.queryByText("Chui holds it until")).toBeNull();
    expect(screen.queryByText("In locker since")).toBeNull();
  });

  it("offers no booking while a parcel is out", async () => {
    api.panel.mockResolvedValue(panel([parcel({ chuiNumber: "C1" })]));
    show();
    await screen.findByRole("button", { name: "Print label" });
    expect(bookButton()).toBeNull();
    expect(screen.queryByText("Send another way", { selector: "summary" })).toBeNull();
  });
});
