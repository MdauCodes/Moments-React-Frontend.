import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComboCard } from "@/lib/combos";

const list = vi.fn();
vi.mock("@/services/comboApi", () => ({ comboApi: { list: (...a: unknown[]) => list(...a) } }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/contexts/SiteConfigContext", () => ({ useSiteConfig: () => ({ whatsappNumber: "254700000000" }) }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addCombo: vi.fn() }) }));
vi.mock("@/contexts/EnquiryContext", () => ({ useEnquiry: () => ({ openEnquiry: vi.fn() }) }));

import CombosIndexPage from "@/routes/combos.index";
import { HomeCombos } from "@/components/combos/HomeCombos";
import { RelatedCombos } from "@/components/combos/RelatedCombos";
import { LoadingImg } from "@/components/combos/LoadingImg";
import { COMBO_LIST_FRESH_MS, COMBO_LIST_MAX_MS, COMBO_LIST_WAIT_MS, comboListFlight, forgetComboList, keepComboList, keptComboList } from "@/lib/comboListMemory";

const card = (n: number): ComboCard => ({
  id: `c${n}`, slug: `set-${n}`, name: `Set number ${n}`, kind: "Cafe", size: "SMALL", pictureUrl: null, price: 1000 + n, inStock: true,
  saving: 100, percent: 5, startingNormalTotal: 1100 + n, itemsPreview: [],
}) as unknown as ComboCard;
const page = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

beforeEach(() => { list.mockReset(); });
afterEach(() => cleanup());

describe("combos while they load", () => {
  it("shows moving card shapes on the Combos page, then the combos", async () => {
    let answer: (c: ComboCard[]) => void = () => {};
    list.mockReturnValue(new Promise((r) => { answer = r; }));
    const { container } = page(<CombosIndexPage />);
    expect(screen.getByRole("status").textContent).toContain("Loading combos");
    expect(container.querySelectorAll(".shimmer").length).toBeGreaterThan(10);
    await waitFor(() => expect(list).toHaveBeenCalled());
    answer([card(1)]);
    await screen.findByText("Set number 1");
    expect(screen.queryByTestId("combo-loading")).toBeNull();
  });

  it("keeps the place on the home page instead of popping in, and goes away if nothing comes", async () => {
    let fail: (e: Error) => void = () => {};
    list.mockReturnValue(new Promise((_, r) => { fail = r; }));
    page(<HomeCombos />);
    expect(screen.getByText("Combo deals for your shop")).toBeTruthy();
    expect(screen.getByTestId("combo-loading")).toBeTruthy();
    await waitFor(() => expect(list).toHaveBeenCalled());
    fail(new Error("down"));
    await waitFor(() => expect(screen.queryByTestId("home-combos")).toBeNull());
  });

  it("sections on one page share one call", async () => {
    list.mockResolvedValue([card(1), card(2)]);
    page(<><HomeCombos /><RelatedCombos current={{ slug: "set-1", kind: "Cafe", size: "SMALL" }} /></>);
    await waitFor(() => expect(screen.queryAllByTestId("combo-loading")).toHaveLength(0));
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("the next page shows the combos at once, with no loader and no new call", () => {
    keepComboList([card(3)]);
    page(<CombosIndexPage />);
    expect(screen.getByText("Set number 3")).toBeTruthy();
    expect(screen.queryByTestId("combo-loading")).toBeNull();
    expect(list).not.toHaveBeenCalled();
  });

  it("an older list is shown at once and replaced, and stays if the store does not answer", async () => {
    keepComboList([card(3)], Date.now() - COMBO_LIST_FRESH_MS - 1000);
    list.mockResolvedValue([card(4)]);
    page(<CombosIndexPage />);
    expect(screen.getByText("Set number 3")).toBeTruthy();
    await screen.findByText("Set number 4");
    cleanup();
    keepComboList([card(5)], Date.now() - COMBO_LIST_FRESH_MS - 1000);
    list.mockRejectedValue(new Error("down"));
    page(<CombosIndexPage />);
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Set number 5")).toBeTruthy();
    expect(screen.queryByTestId("combos-try-again")).toBeNull();
  });

  it("a very old list is never shown", () => {
    keepComboList([card(3)], Date.now() - COMBO_LIST_MAX_MS - 1);
    expect(keptComboList()).toBeNull();
  });

  it("Try again after a failure shows the shapes, then the combos", async () => {
    list.mockRejectedValueOnce(new Error("The store is busy."));
    page(<CombosIndexPage />);
    const again = await screen.findByTestId("combos-try-again");
    list.mockResolvedValue([card(6)]);
    fireEvent.click(again);
    expect(screen.getByTestId("combo-loading")).toBeTruthy();
    await screen.findByText("Set number 6");
  });

  it("an answer that was cut off, or never comes, ends in Try again and not in an endless loader", async () => {
    list.mockResolvedValueOnce(null);
    page(<CombosIndexPage />);
    await screen.findByTestId("combos-try-again");
    cleanup();
    vi.useFakeTimers();
    try {
      list.mockReturnValue(new Promise(() => {}));
      page(<CombosIndexPage />);
      expect(screen.getByTestId("combo-loading")).toBeTruthy();
      await act(async () => { await vi.advanceTimersByTimeAsync(COMBO_LIST_WAIT_MS + 10); });
      expect(screen.getByTestId("combos-try-again")).toBeTruthy();
      expect(comboListFlight.current).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it("a staff change empties the kept list", () => {
    keepComboList([card(3)]);
    forgetComboList();
    expect(keptComboList()).toBeNull();
  });

  it("a picture shimmers until it has arrived", () => {
    render(<LoadingImg src="/a.jpg" alt="A cup" className="h-full" />);
    const img = screen.getByAltText("A cup");
    expect(img.className).toContain("img-shimmer");
    fireEvent.load(img);
    expect(img.className).toBe("h-full");
  });
});
