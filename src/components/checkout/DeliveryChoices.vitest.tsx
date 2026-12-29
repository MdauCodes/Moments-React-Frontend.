// The choice cards: the button chooses, so does the card, "More info" does not until its own Choose button.
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { DeliveryChoices } from "./DeliveryChoices";
import type { DeliveryWay, WayFacts } from "./deliveryWays";

afterEach(cleanup);

const panels = { pickup: null, tuma: null, locker: null, manual: null };
const FACTS: WayFacts = { lockerFee: 249, lockerCount: 87, handDelivery: { feeKes: 150, freeFromKes: 5000 } };
function show(facts: WayFacts = FACTS, way: DeliveryWay | null = null) {
  const onChoose = vi.fn();
  render(<DeliveryChoices way={way} onChoose={onChoose} facts={facts} panels={panels} />);
  return onChoose;
}
const info = (title: string) => fireEvent.click(screen.getByRole("button", { name: `More info: ${title}` }));
const HOURS = /closed|monday|saturday|sunday|8:20|6pm|opening hours/i;

it("chooses by the button and by the card, once each", () => {
  const onChoose = show();
  fireEvent.click(screen.getByRole("button", { name: "Choose pickup" }));
  expect(onChoose.mock.calls).toEqual([["pickup"]]);
  fireEvent.click(within(screen.getByTestId("card-tuma")).getByText(/A rider brings it/));
  expect(onChoose.mock.calls).toEqual([["pickup"], ["tuma"]]);
  for (const b of screen.getAllByRole("button")) expect(b.getAttribute("type")).toBe("button");
});

it("marks the chosen way", () => {
  show(FACTS, "manual");
  const chosen = screen.getByRole("button", { name: "✓ Chosen" });
  expect(chosen.getAttribute("aria-pressed")).toBe("true");
});

it("opens More info without choosing, and chooses from its own button", () => {
  const onChoose = show();
  info("Chui delivery to a smart locker near you");
  const box = screen.getByRole("dialog");
  expect(box.textContent).toContain("KES 249, the same for every locker");
  expect(box.textContent).toContain("87 lockers in and around Nairobi");
  expect(box.textContent).toContain("How it works");
  expect(box.textContent).toContain("Good to know");
  fireEvent.click(within(box).getByText("How it works"));
  expect(onChoose).not.toHaveBeenCalled();
  fireEvent.click(within(box).getByRole("button", { name: "Choose a locker" }));
  expect(onChoose.mock.calls).toEqual([["locker"]]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("closes by Close and Escape without choosing", () => {
  const onChoose = show();
  info("Manual delivery");
  fireEvent.click(within(screen.getByRole("dialog")).getAllByRole("button", { name: "Close" })[1]);
  info("Manual delivery");
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(onChoose).not.toHaveBeenCalled();
});

it("shows the hand delivery fee from the setting, and leaves the line out until it has loaded", () => {
  show({ ...FACTS, handDelivery: { feeKes: 175, freeFromKes: 7000 } });
  info("TumaBoda delivery to my doorstep");
  expect(screen.getByRole("dialog").textContent).toContain("KES 175, or free on orders of KES 7,000");
  cleanup();
  show({ ...FACTS, handDelivery: null });
  info("TumaBoda delivery to my doorstep");
  expect(screen.getByRole("dialog").textContent).not.toContain("our own team");
});

it("says nothing about lockers when they are not offered", () => {
  show({ lockerFee: null, lockerCount: 0, handDelivery: FACTS.handDelivery });
  expect(screen.queryByTestId("card-locker")).toBeNull();
  for (const title of ["Pick up at our shop", "TumaBoda delivery to my doorstep", "Manual delivery"]) {
    info(title);
    expect(document.body.textContent).not.toMatch(/locker|chui/i);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  }
});

it("says nothing about opening hours anywhere", () => {
  show();
  for (const title of ["Pick up at our shop", "TumaBoda delivery to my doorstep", "Manual delivery"]) {
    info(title);
    expect(document.body.textContent).not.toMatch(HOURS);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  }
  info("Chui delivery to a smart locker near you");
  // Chui's own lockers, not our shop.
  expect(document.body.textContent).not.toMatch(/closed|sunday|8:20|6pm/i);
});
