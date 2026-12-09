import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ComboOrderBadge } from "./ComboOrderBadge";

afterEach(cleanup);

describe("ComboOrderBadge", () => {
  it("renders nothing without combos", () => {
    const { container } = render(<ComboOrderBadge items={[{ orderComboId: null }]} showNames />);
    expect(container.innerHTML).toBe("");
  });
  it("renders nothing when items are missing", () => {
    const { container } = render(<ComboOrderBadge items={undefined} />);
    expect(container.innerHTML).toBe("");
  });
  it("shows COMBO for one combo and lists its name in the title", () => {
    render(<ComboOrderBadge items={[{ orderComboId: "a", comboName: "Party" }, { orderComboId: "a", comboName: "Party" }]} />);
    const b = screen.getByTestId("combo-order-badge");
    expect(b.textContent).toBe("COMBO, Combo order: Party");
    expect(b.getAttribute("title")).toBe("Combo order: Party");
    expect(screen.queryByTestId("combo-order-names")).toBeNull();
  });
  it("shows 2 COMBOS for two combos", () => {
    render(<ComboOrderBadge items={[{ orderComboId: "a", comboName: "A" }, { orderComboId: "b", comboName: "B" }]} showNames />);
    expect(screen.getByTestId("combo-order-badge").textContent).toBe("2 COMBOS, Combo order: A, B");
    expect(screen.getByTestId("combo-order-badge").getAttribute("title")).toBe("Combo order: A, B");
    expect(screen.getByTestId("combo-order-names").textContent).toBe("Combo: A, B");
  });
});
