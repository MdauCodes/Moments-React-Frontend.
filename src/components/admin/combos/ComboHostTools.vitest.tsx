import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@/services/adminApi";
import { adminComboApi, type FromTestCombo } from "@/services/adminComboApi";
import { ComboHostTools } from "./ComboHostTools";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const LIVE = "staff.momentspackaging.com";
const TEST = "staff-test.momentspackaging.com";

const rows: FromTestCombo[] = [
  { testId: "t1", name: "Cafe starter", pictureUrl: "https://x/p1.webp", status: "READY", missing: [], liveComboId: null },
  { testId: "t2", name: "Bakery box", pictureUrl: null, status: "MISSING", missing: ["Kraft bag 2kg is not on the live shop"], liveComboId: null },
  { testId: "t3", name: "Juice bar", pictureUrl: "https://x/p3.webp", status: "ALREADY_MOVED", missing: [], liveComboId: "live-9" },
  { testId: "t4", name: "Pizza night", pictureUrl: null, status: "READY", missing: [], liveComboId: null },
];

function renderAt(host: string, onChanged = vi.fn()) {
  render(<MemoryRouter><ComboHostTools hostname={host} onChanged={onChanged} /></MemoryRouter>);
  return onChanged;
}

describe("buttons per host", () => {
  it("live host shows Bring combos from test only", () => {
    renderAt(LIVE);
    expect(screen.getByRole("button", { name: "Bring combos from test" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Refresh products from the live shop" })).toBeNull();
  });
  it("test host shows Refresh products from the live shop only", () => {
    renderAt(TEST);
    expect(screen.getByRole("button", { name: "Refresh products from the live shop" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bring combos from test" })).toBeNull();
    expect(screen.getByText(/copies the live products every time it starts/)).toBeTruthy();
  });
});

describe("bring combos from test, when the store says it is not available", () => {
  it("disables the button and shows the store's message", async () => {
    vi.spyOn(adminComboApi, "fromTestStatus").mockResolvedValue({ available: false, message: "Live has no test settings." });
    renderAt(LIVE);
    expect((await screen.findByTestId("bring-unavailable")).textContent).toBe("Live has no test settings.");
    expect((screen.getByRole("button", { name: "Bring combos from test" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("bring combos from test", () => {
  beforeEach(() => { vi.spyOn(adminComboApi, "fromTestList").mockResolvedValue(rows); });

  it("shows the three statuses in words and only READY ones can be picked", async () => {
    renderAt(LIVE);
    fireEvent.click(screen.getByRole("button", { name: "Bring combos from test" }));
    await screen.findByText("Cafe starter");
    expect(screen.getAllByText("Ready to bring")).toHaveLength(2);
    expect(screen.getByText("Cannot bring yet")).toBeTruthy();
    expect(screen.getByText("Kraft bag 2kg is not on the live shop")).toBeTruthy();
    expect(screen.getByText("Already here")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open the live combo" }).getAttribute("href")).toBe("/admin/combos/live-9");
    expect(screen.getByLabelText("Bring Cafe starter")).toBeTruthy();
    expect(screen.getByLabelText("Bring Pizza night")).toBeTruthy();
    expect(screen.queryByLabelText("Bring Bakery box")).toBeNull();
    expect(screen.queryByLabelText("Bring Juice bar")).toBeNull();
    fireEvent.click(screen.getByLabelText("Select all ready"));
    expect(screen.getByRole("button", { name: "Bring 2 combos" })).toBeTruthy();
  });

  it("brings the picked ones, shows each result and refreshes the list", async () => {
    const bring = vi.spyOn(adminComboApi, "fromTestBring").mockResolvedValue([
      { testId: "t1", ok: true, liveComboId: "live-10", message: null },
      { testId: "t4", ok: false, liveComboId: null, message: "A pack size changed." },
    ]);
    const onChanged = renderAt(LIVE);
    fireEvent.click(screen.getByRole("button", { name: "Bring combos from test" }));
    await screen.findByText("Cafe starter");
    fireEvent.click(screen.getByLabelText("Select all ready"));
    fireEvent.click(screen.getByRole("button", { name: "Bring 2 combos" }));
    const box = await screen.findByTestId("bring-results");
    expect(bring).toHaveBeenCalledWith(["t1", "t4"]);
    expect(box.textContent).toContain("Check them, then switch them on.");
    expect(box.textContent).toContain("Not brought. A pack size changed.");
    expect(screen.getByRole("link", { name: "open it" }).getAttribute("href")).toBe("/admin/combos/live-10");
    expect(onChanged).toHaveBeenCalled();
    await waitFor(() => expect(adminComboApi.fromTestList).toHaveBeenCalledTimes(2));
  });

  it("503 says it is not set up, in plain words", async () => {
    vi.spyOn(adminComboApi, "fromTestList").mockRejectedValue(new ApiError({ status: 503 }));
    renderAt(LIVE);
    fireEvent.click(screen.getByRole("button", { name: "Bring combos from test" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Bringing combos from test is not set up on this shop yet.");
  });
});

describe("refresh products from the live shop", () => {
  it("shows the counts and the reasons under Why skipped", async () => {
    vi.spyOn(adminComboApi, "refreshTestCatalogue").mockResolvedValue({ created: 3, updated: 12, skipped: 2, skippedReasons: ["No price", "No picture"] });
    renderAt(TEST);
    fireEvent.click(screen.getByRole("button", { name: "Refresh products from the live shop" }));
    const box = await screen.findByTestId("refresh-result");
    expect(box.textContent).toContain("Copied: 3 new, 12 updated, 2 skipped");
    expect(screen.getByText("Why skipped")).toBeTruthy();
    expect(screen.getByText("No price")).toBeTruthy();
  });
});
