import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, Link } from "react-router-dom";

vi.mock("@/services/adminApi", () => ({
  adminJson: vi.fn(async () => ({ code: `K${Math.random().toString(36).slice(2, 6)}` })),
}));
vi.mock("@/layouts/AdminLayout", async () => {
  const { createContext } = await import("react");
  return { AdminEmbeddedContext: createContext(false) };
});
vi.mock("@/routes/_adminAuth.admin.combos.index", () => ({
  default: () => (
    <div>
      <p>STAFF COMBOS LIST</p>
      <Link to="/admin/combos/c1">Open c1</Link>
    </div>
  ),
}));
vi.mock("@/routes/_adminAuth.admin.combos.$id", async () => {
  const { COMBO_SAVED_EVENT } = await import("@/services/adminComboApi");
  return {
    default: () => (
      <div>
        <p>STAFF EDITOR</p>
        <button type="button" onClick={() => window.dispatchEvent(new Event(COMBO_SAVED_EVENT))}>
          Save
        </button>
      </div>
    ),
  };
});

import CombosTestPage, { customerPath } from "./_adminAuth.combos-test";
import { adminJson } from "@/services/adminApi";
import { COMBO_SAVED_EVENT as COMBO_SAVED } from "@/services/adminComboApi";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

function frame(): HTMLIFrameElement {
  return screen.getByTitle("Customer side") as HTMLIFrameElement;
}

describe("combos test page", () => {
  it("customer path: only paths on the shop", () => {
    expect(customerPath("/combos/x")).toBe("/combos/x");
    expect(customerPath("https://evil.com")).toBe("/deals");
    expect(customerPath("//evil.com")).toBe("/deals");
    expect(customerPath("deals")).toBe("/deals");
  });

  it("customer side frames the test shop through a one-time pass code; staff side is in the page", async () => {
    window.history.replaceState(null, "", "/combos-test");
    render(
      <BrowserRouter>
        <CombosTestPage />
      </BrowserRouter>,
    );
    expect(screen.getByText("Combos test: customer side | staff side")).toBeTruthy();
    expect(screen.getByText(/made-up data/)).toBeTruthy();
    await waitFor(() =>
      expect(frame().src).toMatch(
        /^https:\/\/shop-test\.momentspackaging\.com\/auth\/test-pass#code=K\w+&next=%2Fdeals$/,
      ),
    );
    expect(adminJson).toHaveBeenCalledWith("/api/v1/auth/test-pass", { method: "POST" });
    expect(await screen.findByText("STAFF COMBOS LIST")).toBeTruthy();

    // Staff side moves inside its own router: the page address stays /combos-test.
    fireEvent.click(screen.getByText("Open c1"));
    expect(await screen.findByText("STAFF EDITOR")).toBeTruthy();
    expect(window.location.pathname).toBe("/combos-test");

    // A save on the staff side reloads the customer side by itself (new frame, new code).
    const before = frame();
    const beforeSrc = before.src;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    await waitFor(() => expect(frame()).not.toBe(before));
    expect(frame().src).not.toBe(beforeSrc);

    // Address bar: /combos and a typed combo page.
    fireEvent.click(screen.getByRole("button", { name: "/combos" }));
    await waitFor(() => expect(frame().src).toMatch(/next=%2Fcombos$/));
    fireEvent.change(screen.getByLabelText("Customer page"), { target: { value: "/combos/party" } });
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() => expect(frame().src).toMatch(/next=%2Fcombos%2Fparty$/));

    // Phone width toggle exists for both sides.
    expect(screen.getByRole("button", { name: "Customer side" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Staff side" })).toBeTruthy();
  });

  it("panes: half each, widen, hide, folded bar, keys, remembered", async () => {
    window.history.replaceState(null, "", "/combos-test");
    const view = render(
      <BrowserRouter>
        <CombosTestPage />
      </BrowserRouter>,
    );
    const panes = () => view.container.querySelector("[data-layout]") as HTMLElement;
    const pane = (name: string) => screen.getByRole("region", { name });
    expect(panes().dataset.layout).toBe("both");
    expect(pane("Customer side").className).toContain("md:w-1/2");
    expect(pane("Staff side").className).toContain("md:w-1/2");

    fireEvent.click(screen.getByRole("button", { name: "Widen customer side" }));
    expect(panes().dataset.layout).toBe("customer");
    expect(pane("Staff side").dataset.folded).toBe("true");
    expect(window.localStorage.getItem("mpk_combos_test_layout")).toBe("customer");
    // The staff side stays mounted while folded (unsaved edits survive).
    expect(await screen.findByText("STAFF COMBOS LIST")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Show staff side" }));
    expect(panes().dataset.layout).toBe("both");

    fireEvent.click(screen.getByRole("button", { name: "Hide staff side" }));
    expect(panes().dataset.layout).toBe("customer");
    fireEvent.click(screen.getAllByRole("button", { name: "Side by side" })[0]);
    expect(panes().dataset.layout).toBe("both");

    fireEvent.keyDown(window, { key: "2", ctrlKey: true });
    expect(panes().dataset.layout).toBe("staff");
    expect(pane("Customer side").dataset.folded).toBe("true");
    fireEvent.keyDown(window, { key: "0", ctrlKey: true });
    expect(panes().dataset.layout).toBe("both");
    fireEvent.keyDown(window, { key: "1", ctrlKey: true });
    view.unmount();

    // Opened again: the last layout is back.
    render(
      <BrowserRouter>
        <CombosTestPage />
      </BrowserRouter>,
    );
    expect((document.querySelector("[data-layout]") as HTMLElement).dataset.layout).toBe("customer");
  });

  it("customer side: device picker with true sizes, rotate, zoom and a caption; the choice is kept", async () => {
    window.history.replaceState(null, "", "/combos-test");
    render(
      <BrowserRouter>
        <CombosTestPage />
      </BrowserRouter>,
    );
    await waitFor(() => expect(frame().src).toMatch(/test-pass/));
    expect(frame().getAttribute("width")).toBe("440");
    expect(frame().getAttribute("height")).toBe("956");
    expect(screen.getByTestId("device-caption").textContent).toBe("iPhone 17 Pro Max: 440 x 956, 100%");

    fireEvent.change(screen.getByLabelText("Device"), { target: { value: "ipad" } });
    expect(frame().getAttribute("width")).toBe("834");
    fireEvent.click(screen.getByRole("button", { name: "Rotate" }));
    expect(frame().getAttribute("width")).toBe("1194");
    expect(frame().getAttribute("height")).toBe("834");
    fireEvent.click(screen.getByRole("button", { name: "50%" }));
    expect(screen.getByTestId("device-caption").textContent).toBe("iPad 11 portrait: 1194 x 834, 50%");
    expect(JSON.parse(window.localStorage.getItem("mpk_combos_test_device") ?? "{}")).toEqual({ device: "ipad", rotated: true, zoom: 50 });

    // A save on the staff side reloads the frame and keeps the device.
    const before = frame();
    await act(async () => {
      window.dispatchEvent(new Event(COMBO_SAVED));
    });
    await waitFor(() => expect(frame()).not.toBe(before));
    expect(frame().getAttribute("width")).toBe("1194");

    fireEvent.change(screen.getByLabelText("Device"), { target: { value: "laptop" } });
    expect(screen.getByRole("button", { name: "Rotate" })).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Device"), { target: { value: "fit" } });
    expect(screen.queryByTestId("device-frame")).toBeNull();
    expect(frame()).toBeTruthy();
  });
});
