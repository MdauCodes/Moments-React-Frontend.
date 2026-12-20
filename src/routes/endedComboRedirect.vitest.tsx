import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/hooks/useComboList", () => ({ useComboList: () => ({ cards: [], error: null, retry: vi.fn() }) }));

import CombosIndexPage from "./combos.index";

afterEach(cleanup);

const openAt = (state?: unknown) =>
  render(<MemoryRouter initialEntries={[{ pathname: "/combos", state }]}><CombosIndexPage /></MemoryRouter>);

describe("all combos page after an ended combo link", () => {
  it("says the combo has ended", () => {
    openAt({ goneCombo: "ENDED" });
    expect(screen.getByTestId("gone-combo-note").textContent).toBe("The combo you opened has ended. Here are the combos you can order today.");
  });
  it("says the combo is not available when the store could not find it", () => {
    openAt({ goneCombo: "MISSING" });
    expect(screen.getByTestId("gone-combo-note").textContent).toContain("is not available");
  });
  it("shows no note on a normal visit", () => {
    openAt();
    expect(screen.queryByTestId("gone-combo-note")).toBeNull();
  });
});
