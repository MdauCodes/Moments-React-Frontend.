// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ComboKindExtras, FreeDeliveryNote, comboWhatsappHref, freeDeliveryApplies } from "./ComboExtras";
import { moveItem } from "@/components/admin/combos/KindExtrasEditor";

describe("combo page extras", () => {
  it("builds the WhatsApp link with the combo name and page", () => {
    const href = comboWhatsappHref("Coffee Shop Starter", "coffee-shop-starter");
    expect(href).toMatch(/^https:\/\/wa\.me\/\d+\?text=/);
    const text = decodeURIComponent(href.split("?text=")[1]);
    expect(text).toBe("Hi Moments, I'm interested in the Coffee Shop Starter combo: https://momentspackaging.com/combos/coffee-shop-starter");
  });
  it("free delivery from KES 5,000", () => {
    expect(freeDeliveryApplies(4999)).toBe(false);
    expect(freeDeliveryApplies(5000)).toBe(true);
    expect(freeDeliveryApplies(null)).toBe(false);
    const { rerender } = render(<FreeDeliveryNote price={4999} />);
    expect(screen.queryByTestId("free-delivery")).toBeNull();
    rerender(<FreeDeliveryNote price={5000} />);
    expect(screen.getByText("Free delivery in Nairobi CBD")).toBeTruthy();
  });
  it("shows Who it's for and FAQ only when present", () => {
    const { container, rerender } = render(<ComboKindExtras />);
    expect(container.innerHTML).toBe("");
    rerender(<ComboKindExtras whoFor={null} faqs={[]} />);
    expect(container.innerHTML).toBe("");
    rerender(<ComboKindExtras whoFor="Cafes opening soon." faqs={[{ question: "How long?", answer: "Two days." }]} />);
    expect(screen.getByText("Cafes opening soon.")).toBeTruthy();
    expect(screen.getByText("How long?")).toBeTruthy();
    rerender(<ComboKindExtras whoFor="Only who" />);
    expect(screen.queryByTestId("combo-faq")).toBeNull();
  });
  it("moves FAQ items", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a"], 0, 1)).toEqual(["a"]);
  });
});
