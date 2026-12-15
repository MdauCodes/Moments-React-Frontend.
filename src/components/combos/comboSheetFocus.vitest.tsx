import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ComboSheet } from "./ComboSheet";
import { ComboBannerRail } from "./ComboBannerRail";

vi.mock("@/components/combos/ComboBanner", () => ({ ComboBanner: ({ card }: { card: { name: string } }) => <p>{card.name}</p> }));
afterEach(cleanup);

function Page() {
  const [open, setOpen] = useState(false);
  return <><button type="button" onClick={() => setOpen(true)}>Open</button>{open && <ComboSheet title="Add" onClose={() => setOpen(false)}><button type="button">Last</button></ComboSheet>}</>;
}

describe("combo sheet with a keyboard", () => {
  it("takes the focus, keeps Tab inside, closes on Escape and gives the focus back", () => {
    render(<Page />);
    const opener = screen.getByText("Open");
    opener.focus();
    fireEvent.click(opener);
    const box = screen.getByRole("dialog");
    expect(document.activeElement).toBe(box);
    const last = screen.getByText("Last");
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(box.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(last);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe("combo banners side to side", () => {
  it("moves with back and next and says where it is, however many combos there are", () => {
    const cards = Array.from({ length: 33 }, (_, i) => ({ id: `c${i}`, name: `Combo ${i}` })) as never;
    render(<ComboBannerRail cards={cards} label="Combo deals" />);
    expect(screen.getByTestId("rail-count").textContent).toBe("1 of 33");
    expect((screen.getByLabelText("Show the combo before") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Show the next combo"));
    expect(screen.getByTestId("rail-count").textContent).toBe("2 of 33");
  });
});
