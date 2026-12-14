import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// These tests mount the whole editor several times each; on a busy machine 5 seconds is too tight.
vi.setConfig({ testTimeout: 30000 });
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("@/layouts/AdminLayout", async () => {
  const { createContext } = await import("react");
  return { AdminEmbeddedContext: createContext(false), AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
const authUser = vi.hoisted(() => ({ current: null as { id: string } | null }));
const nameBox = () => screen.getByLabelText("Name") as HTMLInputElement;
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: authUser.current }) }));
vi.mock("@/components/admin/combos/ComboHostTools", () => ({ ComboHostTools: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn(), message: vi.fn() } }));

import AdminCombosIndexPage from "./_adminAuth.admin.combos.index";
import AdminComboEditPage from "./_adminAuth.admin.combos.$id";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";
import { navSections, resolveActiveNav } from "@/layouts/adminNav";
import { draftKey, draftScope } from "@/lib/comboEditDraft";
import { toast } from "sonner";
import { ApiError } from "@/services/adminApi";

function combo(over: Partial<AdminCombo> = {}): AdminCombo {
  return {
    id: "c1", slug: "cafe", name: "Cafe pack", description: null, businessKindId: null, businessKindName: "Cafe", size: "SMALL", mode: "FIXED",
    percentOff: 10, startsAt: null, endsAt: null, status: "DRAFT", hidden: false, pictureId: "p1", pictureCurrent: true,
    version: 1, largestPercent: 20, createdAt: "2026-01-01", updatedAt: "", hasWarnings: false, warnings: [],
    items: [
      { id: "s1", productId: "a", productName: "Pan", packQuantity: 1, packName: null, quantity: 1, allowOversell: false, replacements: [] },
      { id: "s2", productId: "b", productName: "Tray", packQuantity: 1, packName: null, quantity: 1, allowOversell: false, replacements: [] },
    ],
    ...over,
  };
}

let online = true;
function setOnline(v: boolean) {
  online = v;
  act(() => { window.dispatchEvent(new Event(v ? "online" : "offline")); });
}

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}{l.search}</div>;
}

function openAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/combos" element={<><AdminCombosIndexPage /><Where /></>} />
        <Route path="/admin/combos/:id" element={<AdminComboEditPage />} />
      </Routes>
    </MemoryRouter>,
  );
}
const rowsOf = () => screen.queryAllByTestId(/^combo-row-/);

beforeEach(() => {
  online = true;
  authUser.current = null;
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => online });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.spyOn(adminComboApi, "kinds").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "get").mockResolvedValue(combo());
  vi.spyOn(adminComboApi, "pictures").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "changes").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "neverList").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "tryIt").mockResolvedValue({ largestPercent: 20, result: { sellable: true, lines: [] } as never });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

describe("side menu", () => {
  it("has a Combos section of its own holding every combo screen", () => {
    const s = navSections.find((x) => x.label === "Combos");
    expect(s?.items.map((i) => i.to)).toEqual(["/admin/combos", "/admin/combos/new", "/admin/combos/kinds", "/admin/combos/swaps", "/admin/combos/limits", "/admin/combos/profit", "/admin/combos/sales"]);
    expect(navSections.find((x) => x.label === "Products")?.items.some((i) => i.to.startsWith("/admin/combos"))).toBe(false);
    expect(resolveActiveNav("/admin/combos/abc123", navSections)).toEqual({ activeTo: "/admin/combos", activeSectionLabel: "Combos" });
    expect(resolveActiveNav("/admin/combos/kinds", navSections).activeTo).toBe("/admin/combos/kinds");
  });
});

describe("combos list: search, reload, offline", () => {
  const three = () => [
    combo({ id: "a", name: "Alpha", slug: "alpha-start", status: "ON" }),
    combo({ id: "b", name: "Bravo", slug: "bravo", businessKindName: "Bakery", items: [{ id: "x", productId: "k", productName: "Kraft bread bag", packQuantity: 1, packName: null, quantity: 1, replacements: [] }] }),
    combo({ id: "c", name: "Charlie", slug: "charlie", status: "OFF" }),
  ];

  it("finds a combo by name, link, kind of business or product, and says how many match", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue(three());
    openAt("/admin/combos");
    await screen.findByText("Alpha");
    expect(screen.getByTestId("combo-count").textContent).toContain("3 combos");
    const box = screen.getByLabelText("Search combos");
    for (const [q, name] of [["charl", "Charlie"], ["alpha-st", "Alpha"], ["bakery", "Bravo"], ["bread bag", "Bravo"]] as const) {
      fireEvent.change(box, { target: { value: q } });
      expect(rowsOf()).toHaveLength(1);
      expect(screen.getByText(name)).toBeTruthy();
      expect(screen.getByTestId("combo-count").textContent).toContain("Showing 1 of 3 combos");
    }
  });

  it("keeps search and filters in the address, and reads them back", async () => {
    vi.spyOn(adminComboApi, "list").mockResolvedValue(three());
    openAt("/admin/combos?q=a&status=OFF");
    await screen.findByText("Charlie");
    expect(rowsOf()).toHaveLength(1);
    expect((screen.getByLabelText("Search combos") as HTMLInputElement).value).toBe("a");
    expect(screen.getByTestId("chip-OFF").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("chip-ON"));
    expect(screen.getByTestId("where").textContent).toBe("/admin/combos?q=a&status=ON");
    fireEvent.click(screen.getAllByText("Clear search and filters")[0]);
    expect(screen.getByTestId("where").textContent).toBe("/admin/combos");
    expect(rowsOf()).toHaveLength(3);
  });

  it("Reload list gets the list again without leaving the page", async () => {
    const list = vi.spyOn(adminComboApi, "list").mockResolvedValueOnce(three()).mockResolvedValueOnce([...three(), combo({ id: "d", name: "Delta" })]);
    openAt("/admin/combos");
    await screen.findByText("Alpha");
    fireEvent.click(screen.getByTestId("reload-list"));
    expect(await screen.findByText("Delta")).toBeTruthy();
    expect(list).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("combo-count").textContent).toMatch(/loaded at \d\d:\d\d/);
  });

  it("offline: says so, keeps the list, waits on actions, and reloads by itself when back", async () => {
    const list = vi.spyOn(adminComboApi, "list").mockResolvedValue(three());
    openAt("/admin/combos");
    await screen.findByText("Alpha");
    setOnline(false);
    expect(screen.getByTestId("offline-note").textContent).toContain("You are offline");
    expect(rowsOf()).toHaveLength(3);
    expect((screen.getByTestId("reload-list") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getAllByText("Copy combo")[0].closest("button") as HTMLButtonElement).disabled).toBe(true);
    setOnline(true);
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("offline-note")).toBeNull();
  });
});

describe("combo editor: work is never lost", () => {

  it("keeps unsaved changes on the device and offers them back on the next visit", async () => {
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "Cafe pack big" } });
    expect(screen.getByTestId("unsaved-chip")).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem(draftKey("c1"))).toContain("Cafe pack big"));
    cleanup();

    openAt("/admin/combos/c1?step=1");
    await screen.findByTestId("kept-offer");
    // nothing to type into until the kept copy is answered, so it cannot be written over
    expect(screen.getByTestId("editor-blocked").textContent).toContain("Choose first");
    expect(screen.queryByLabelText("Name")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bring back my changes" }));
    expect(nameBox().value).toBe("Cafe pack big");
    expect(screen.queryByTestId("kept-offer")).toBeNull();
    cleanup();

    openAt("/admin/combos/c1?step=1");
    await screen.findByTestId("kept-offer");
    fireEvent.click(screen.getByRole("button", { name: "Throw them away" }));
    expect(localStorage.getItem(draftKey("c1"))).toBeNull();
  });

  it("Reload combo asks first when there are unsaved changes, then offers them back", async () => {
    const get = vi.spyOn(adminComboApi, "get");
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "Changed" } });
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.click(screen.getByTestId("reload-combo"));
    expect(window.confirm).toHaveBeenCalled();
    expect(nameBox().value).toBe("Changed");
    fireEvent.click(screen.getByTestId("reload-combo"));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    await screen.findByTestId("kept-offer");
    fireEvent.click(screen.getByRole("button", { name: "Throw them away" }));
    expect(nameBox().value).toBe("Cafe pack");
  });

  it("saving offline keeps the changes and saves them when the connection returns", async () => {
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo({ name: "Offline name", version: 2 }));
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    setOnline(false);
    expect(screen.getByTestId("editor-offline").textContent).toContain("You are offline");
    fireEvent.change(nameBox(), { target: { value: "Offline name" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(update).not.toHaveBeenCalled();
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("saved when the connection returns"));
    expect(JSON.parse(localStorage.getItem(draftKey("c1"))!).pendingSave).toBe(true);
    setOnline(true);
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1].name).toBe("Offline name");
    await waitFor(() => expect(localStorage.getItem(draftKey("c1"))).toBeNull());
  });

  it("a lost connection during Save is treated like offline, not as an error", async () => {
    const update = vi.spyOn(adminComboApi, "update").mockRejectedValueOnce(new TypeError("Failed to fetch"));
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "X" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("kept on this device")));
  });

  it("Ctrl+S saves", async () => {
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo());
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "Saved by keys" } });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  });
});

describe("combo editor: reviewer points", () => {
  const nameBox = () => screen.getByLabelText("Name") as HTMLInputElement;

  it("Ctrl+S twice on a new combo creates it once", async () => {
    let resolve!: (c: AdminCombo) => void;
    const create = vi.spyOn(adminComboApi, "create").mockImplementation(() => new Promise((r) => { resolve = r; }));
    openAt("/admin/combos/new");
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "New one" } });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    await act(async () => { resolve(combo({ id: "n1" })); });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("a brought-back copy is saved against the version it started from, so the store can refuse it", async () => {
    vi.mocked(adminComboApi.get).mockResolvedValue(combo({ version: 3 }));
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo({ version: 4 }));
    // a real kept copy made on version 1: open, edit, leave
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "Old edit" } });
    await waitFor(() => expect(localStorage.getItem(draftKey("c1"))).toContain("Old edit"));
    const kept = JSON.parse(localStorage.getItem(draftKey("c1"))!);
    kept.baseVersion = 1;
    localStorage.setItem(draftKey("c1"), JSON.stringify(kept));
    cleanup();
    openAt("/admin/combos/c1?step=1");
    fireEvent.click(await screen.findByRole("button", { name: "Bring back my changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1].version).toBe(1);
  });

  it("opened while offline: nothing to edit, and the combo loads when the connection returns", async () => {
    const get = vi.mocked(adminComboApi.get);
    get.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    online = false;
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(screen.getByTestId("editor-blocked").textContent).toContain("has not loaded yet"));
    expect(screen.queryByLabelText("Name")).toBeNull();
    setOnline(true);
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
  });

  it("typing while a save runs keeps the new typing", async () => {
    let resolve!: (c: AdminCombo) => void;
    vi.spyOn(adminComboApi, "update").mockImplementation(() => new Promise((r) => { resolve = r; }));
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    fireEvent.change(nameBox(), { target: { value: "First and more" } });
    await act(async () => { resolve(combo({ name: "First", version: 2 })); });
    expect(nameBox().value).toBe("First and more");
    expect(screen.getByTestId("unsaved-chip")).toBeTruthy();
  });
});

describe("combo editor: products step", () => {
  it("the quantity box can be cleared while typing", async () => {
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(combo());
    openAt("/admin/combos/c1?step=2");
    const qty = (await screen.findByLabelText("Quantity of Pan")) as HTMLInputElement;
    fireEvent.change(qty, { target: { value: "" } });
    expect(qty.value).toBe("");
    fireEvent.change(qty, { target: { value: "5" } });
    expect(qty.value).toBe("5");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1].items[0].quantity).toBe(5);
  });

  it("Remove product can be undone, back in its place", async () => {
    openAt("/admin/combos/c1?step=2");
    fireEvent.click(await screen.findByRole("button", { name: "Remove product Pan" }));
    expect(screen.queryByLabelText("Quantity of Pan")).toBeNull();
    const call = vi.mocked(toast.success).mock.calls.find((c) => String(c[0]).includes("Pan removed"));
    expect(call).toBeTruthy();
    const undo = (call![1] as { action: { label: string; onClick: () => void } }).action;
    expect(undo.label).toBe("Undo");
    act(() => undo.onClick());
    const boxes = screen.getAllByLabelText(/^Quantity of /).map((b) => b.getAttribute("aria-label"));
    expect(boxes).toEqual(["Quantity of Pan", "Quantity of Tray"]);
  });

  it("edits typed while a save fails offline are the ones kept", async () => {
    let fail!: (e: unknown) => void;
    vi.spyOn(adminComboApi, "update").mockImplementation(() => new Promise((_, rej) => { fail = rej; }));
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "First" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    fireEvent.change(nameBox(), { target: { value: "Second typed during save" } });
    setOnline(false);
    await act(async () => { fail(new TypeError("Failed to fetch")); });
    await waitFor(() => expect(localStorage.getItem(draftKey("c1"))).toContain("Second typed during save"));
    expect(JSON.parse(localStorage.getItem(draftKey("c1"))!).pendingSave).toBe(true);
  });

  it("a copy kept after the edited-elsewhere warning still remembers the version it started from", async () => {
    vi.mocked(adminComboApi.get).mockResolvedValue(combo({ version: 3 }));
    vi.spyOn(adminComboApi, "update").mockRejectedValue(new ApiError({ message: "Someone else saved", status: 409, code: "COMBO_EDITED_ELSEWHERE" }));
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "Old edit" } });
    await waitFor(() => expect(localStorage.getItem(draftKey("c1"))).toContain("Old edit"));
    const kept = JSON.parse(localStorage.getItem(draftKey("c1"))!);
    kept.baseVersion = 1;
    localStorage.setItem(draftKey("c1"), JSON.stringify(kept));
    cleanup();
    openAt("/admin/combos/c1?step=1");
    fireEvent.click(await screen.findByRole("button", { name: "Bring back my changes" }));
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    fireEvent.change(nameBox(), { target: { value: "Old edit 2" } });
    await waitFor(() => expect(localStorage.getItem(draftKey("c1"))).toContain("Old edit 2"));
    expect(JSON.parse(localStorage.getItem(draftKey("c1"))!).baseVersion).toBe(1);
  });

  it("kept copies are separate for each signed-in staff member", async () => {
    authUser.current = { id: "u1" };
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    fireEvent.change(nameBox(), { target: { value: "Mine" } });
    await waitFor(() => expect(localStorage.getItem(draftKey(draftScope("u1", "c1")))).toContain("Mine"));
    expect(localStorage.getItem(draftKey("c1"))).toBeNull();
    cleanup();
    authUser.current = { id: "u2" };
    openAt("/admin/combos/c1?step=1");
    await waitFor(() => expect(nameBox().value).toBe("Cafe pack"));
    expect(screen.queryByTestId("kept-offer")).toBeNull();
  });
});
