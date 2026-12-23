import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
vi.mock("@/config/api", () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));
vi.mock("@/services/adminApi", () => ({ adminFetch: vi.fn() }));
vi.mock("@/components/SiteHeader", () => ({ SiteHeader: () => null }));
vi.mock("@/data/products", () => ({ whatsappLink: () => "https://wa.me/254700000000" }));

import ConfirmOrderPage from "./confirm.$token";

const order = {
  firstName: "Amina",
  lines: [{ picture: null, name: "Paper cup", size: "8oz", pack: "Packet of 50", pieces: 100, price: 2.5, lineTotal: 500 }],
  delivery: 0,
  total: 500,
  status: "PENDING",
};
const reply = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
const posts = () => apiFetch.mock.calls.filter((c) => c[1]?.method === "POST");

const show = () =>
  render(
    <MemoryRouter initialEntries={["/confirm/tok123"]}>
      <Routes>
        <Route path="/confirm/:token" element={<ConfirmOrderPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => apiFetch.mockReset());
afterEach(cleanup);

describe("confirm your order", () => {
  it("shows the order and posts nothing until a button is pressed", async () => {
    apiFetch.mockResolvedValue(reply(order));
    show();
    await screen.findByText("Amina, please check your order");
    expect(screen.getByText("Paper cup")).toBeTruthy();
    expect(screen.getByText("Free")).toBeTruthy();
    expect(screen.getByText("Price per piece: KSh 2.50")).toBeTruthy();
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0][0]).toBe("/api/v1/public/order-confirm/tok123");
    expect(posts()).toHaveLength(0);
  });

  it.each([
    [null, "Not included yet, we will tell you", "Total before delivery"],
    [0, "Free", "Total"],
    [250, "KSh 250", "Total"],
  ])("words a delivery fee of %s", async (delivery, shown, label) => {
    apiFetch.mockResolvedValue(reply({ ...order, delivery, total: 750 }));
    show();
    await screen.findByText("Amina, please check your order");
    expect(screen.getByText("Delivery").nextSibling?.textContent).toBe(shown);
    expect(screen.getByText(label).nextSibling?.textContent).toBe("KSh 750");
  });

  it("confirms", async () => {
    apiFetch.mockResolvedValueOnce(reply(order)).mockResolvedValueOnce(reply({}));
    show();
    fireEvent.click(await screen.findByText("Yes, this is my order"));
    await screen.findByText("Thank you, your order is confirmed");
    expect(posts()[0][0]).toBe("/api/v1/public/order-confirm/tok123/answer");
    expect(posts()[0][1].json).toEqual({ answer: "CONFIRMED" });
  });

  it("sends what is wrong", async () => {
    apiFetch.mockResolvedValueOnce(reply(order)).mockResolvedValueOnce(reply({}));
    show();
    fireEvent.click(await screen.findByText("Something is wrong"));
    fireEvent.change(screen.getByLabelText("What is wrong?"), { target: { value: " bigger size " } });
    fireEvent.click(screen.getByText("Send"));
    await screen.findByText("Thank you, we have your note");
    expect(posts()[0][1].json).toEqual({ answer: "CHANGES", note: "bigger size" });
  });

  it.each([
    ["CONFIRMED", "Thank you, your order is confirmed"],
    ["CHANGES", "Thank you, we have your note"],
    ["USED", "Your order has been placed"],
  ])("shows a finished link (%s) with no answer buttons", async (status, heading) => {
    apiFetch.mockResolvedValue(reply({ ...order, status }));
    show();
    await screen.findByText(heading);
    expect(screen.queryByText("Yes, this is my order")).toBeNull();
  });

  it("says an expired link no longer works", async () => {
    apiFetch.mockResolvedValue(reply({}, 404));
    show();
    await screen.findByText("This link no longer works");
  });

  it("offers to try again when loading fails", async () => {
    apiFetch.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(reply(order));
    show();
    fireEvent.click(await screen.findByText("Try again"));
    await screen.findByText("Amina, please check your order");
  });

  it("says so when a refused answer is still waiting", async () => {
    apiFetch
      .mockResolvedValueOnce(reply(order))
      .mockResolvedValueOnce(reply({}, 400))
      .mockResolvedValueOnce(reply(order));
    show();
    fireEvent.click(await screen.findByText("Yes, this is my order"));
    await screen.findByText(/Your answer was not accepted/);
  });

  it("keeps the buttons when sending fails, and shows the real state when already answered", async () => {
    apiFetch
      .mockResolvedValueOnce(reply(order))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(reply({}, 409))
      .mockResolvedValueOnce(reply({ ...order, status: "CHANGES" }));
    show();
    fireEvent.click(await screen.findByText("Yes, this is my order"));
    await screen.findByRole("alert");
    await waitFor(() => expect((screen.getByText("Yes, this is my order") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText("Yes, this is my order"));
    await screen.findByText("Thank you, we have your note");
  });
});
