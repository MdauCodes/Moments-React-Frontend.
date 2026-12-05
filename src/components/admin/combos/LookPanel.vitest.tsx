import { afterEach, describe, expect, it } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LookPanel } from "./LookPanel";
import { presetLook, type ComboLook } from "@/lib/comboLook";

afterEach(cleanup);

let last: ComboLook | null = null;
function Harness() {
  const [look, setLook] = useState<ComboLook>(presetLook("BOLD"));
  last = look;
  return <LookPanel look={look} onChange={setLook} />;
}

const openAdvanced = () => fireEvent.click(screen.getByRole("button", { name: "Show advanced options" }));

describe("Look step", () => {
  it("fonts, sizes and colours are under a closed fold that the button opens", () => {
    render(<Harness />);
    expect(screen.queryByRole("radiogroup", { name: "Headline font" })).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Quick styles" })).toBeTruthy();
    openAdvanced();
    expect(screen.getByRole("radiogroup", { name: "Headline font" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide advanced options" }));
    expect(screen.queryByRole("radiogroup", { name: "Headline font" })).toBeNull();
  });
  it("8 quick styles; a change shows Custom and Back to preset", () => {
    render(<Harness />);
    const styles = screen.getByRole("radiogroup", { name: "Quick styles" });
    expect(styles.querySelectorAll("[role=radio]")).toHaveLength(8);
    fireEvent.click(screen.getByRole("radio", { name: /Night market/ }));
    expect(last?.preset).toBe("NIGHT");
    expect(screen.queryByTestId("look-custom")).toBeNull();

    fireEvent.click(screen.getByRole("radio", { name: "Centre" }));
    expect(last?.align).toBe("center");
    expect(screen.getByTestId("look-custom")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to preset" }));
    expect(last).toEqual(presetLook("NIGHT"));
  });
  it("separate fonts for the headline and other words, from the eight", () => {
    render(<Harness />);
    openAdvanced();
    const head = screen.getByRole("radiogroup", { name: "Headline font" });
    expect(head.querySelectorAll("[role=radio]")).toHaveLength(8);
    fireEvent.click(head.querySelector("[role=radio]:nth-child(7)") as HTMLElement);
    expect(last?.fonts.headline).toBe("baloo");
    const body = screen.getByRole("radiogroup", { name: "Other words font" });
    fireEvent.click(body.querySelector("[role=radio]:nth-child(5)") as HTMLElement);
    expect(last?.fonts).toEqual({ headline: "baloo", body: "poppins" });
  });
  it("sizes, fine size, weight and caps", () => {
    render(<Harness />);
    openAdvanced();
    fireEvent.click(screen.getByRole("radiogroup", { name: "Price size" }).querySelector("[aria-checked=false]:last-child") as HTMLElement);
    expect(last?.sizes.price).toBe("XL");
    fireEvent.change(screen.getByLabelText("Selling line fine size"), { target: { value: "120" } });
    expect(last?.fine).toEqual({ line: 120 });
    fireEvent.change(screen.getByLabelText("Selling line fine size"), { target: { value: "100" } });
    expect(last?.fine).toBeUndefined();
    fireEvent.click(screen.getByRole("radio", { name: "Regular" }));
    expect(last?.headlineWeight).toBe("regular");
    fireEvent.click(screen.getByLabelText("ALL CAPS"));
    expect(last?.headlineCaps).toBe(true);
  });
  it("solid, 2 or 3 colour background; hex typed in any form; contrast warning in words", () => {
    render(<Harness />);
    openAdvanced();
    fireEvent.click(screen.getByRole("radio", { name: "One colour" }));
    expect(last?.colors.bg2).toBeUndefined();
    fireEvent.click(screen.getByRole("radio", { name: "3 colour blend" }));
    expect(last?.colors.bg3).toBeTruthy();
    expect(last?.colors.gradientDir).toBe("down-right");
    fireEvent.click(screen.getByRole("radio", { name: "Top to bottom" }));
    expect(last?.colors.gradientDir).toBe("down");
    fireEvent.click(screen.getByRole("radio", { name: "One colour" }));
    fireEvent.change(screen.getByLabelText("Background"), { target: { value: "fff" } });
    expect(last?.colors.bg).toBe("#FFFFFF");
    // White headline on white: warned.
    expect(screen.getAllByTestId("contrast-warning")[0].textContent).toBe("Hard to read on this background. Try a darker colour.");
    fireEvent.change(screen.getByLabelText("Headline"), { target: { value: "rgb(0,0,0)" } });
    expect(last?.colors.headline).toBe("#000000");
  });
  it("Same on phone off keeps a phone headline size and alignment", () => {
    render(<Harness />);
    openAdvanced();
    fireEvent.click(screen.getByLabelText("Same on phone"));
    expect(last?.phone).toEqual({ headlineSize: "L", align: "left" });
    fireEvent.click(screen.getByRole("radiogroup", { name: "Headline size on phones" }).querySelector("[role=radio]") as HTMLElement);
    expect(last?.phone?.headlineSize).toBe("S");
    fireEvent.click(screen.getByLabelText("Same on phone"));
    expect(last?.phone).toBeUndefined();
  });
});
