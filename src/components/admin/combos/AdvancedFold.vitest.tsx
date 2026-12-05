import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AdvancedFold } from "./AdvancedFold";
import { effectiveLayout } from "@/lib/comboTestView";

afterEach(cleanup);

describe("advanced options fold", () => {
  it("is closed by default and opens and closes with its button", () => {
    render(<AdvancedFold><p>Hidden from the shop list</p></AdvancedFold>);
    expect(screen.queryByText("Hidden from the shop list")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show advanced options" }));
    expect(screen.getByText("Hidden from the shop list")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hide advanced options" }));
    expect(screen.queryByText("Hidden from the shop list")).toBeNull();
  });
});

describe("effectiveLayout", () => {
  it("folds only the default layout, only while there is nothing to preview", () => {
    expect(effectiveLayout("both", false, false)).toBe("staff");
    expect(effectiveLayout("both", true, false)).toBe("both");
    expect(effectiveLayout("both", false, true)).toBe("both");
    expect(effectiveLayout("customer", false, false)).toBe("customer");
    expect(effectiveLayout("staff", true, false)).toBe("staff");
  });
});
