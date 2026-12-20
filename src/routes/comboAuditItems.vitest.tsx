import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/contexts/AdminAuthContext", () => ({ useAuth: () => ({ isAdmin: true, user: null }) }));
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const toastMock = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn(), message: vi.fn() }));
vi.mock("sonner", () => ({ toast: toastMock }));
vi.mock("@/layouts/AdminLayout", async () => {
  const { createContext } = await import("react");
  return { AdminEmbeddedContext: createContext(false), AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> };
});
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/combos/ComboSwapControl", () => ({ ComboSwapControl: () => null }));
vi.mock("@/components/combos/MoreCombos", () => ({ MoreCombos: () => null }));
vi.mock("@/components/RewardDeliveryBanners", () => ({ RewardDeliveryBanners: () => null, REWARD_BANNER_SPACER_CLASS: "" }));
vi.mock("@/components/QuickAddProductStrip", () => ({ QuickAddProductStrip: () => null }));
vi.mock("@/components/LidSuggestions", () => ({ LidSuggestions: () => null }));

const api = vi.hoisted(() => ({ detail: vi.fn(), price: vi.fn(async (): Promise<any> => ({ comboVersion: 1, result: { normalTotal: 1000, percent: 10, saving: 100, discount: 100, totalToPay: 900, sellable: true, lines: [], unavailableProducts: [] } })), list: vi.fn(), cartAdd: vi.fn(), cartReplace: vi.fn(), cartRemove: vi.fn() }));
vi.mock("@/services/comboApi", async (orig) => ({ ...(await orig<typeof import("@/services/comboApi")>()), comboApi: api }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ authChecked: true, isAuthenticated: false, user: null }), getAccessToken: () => null }));

const cartState = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/contexts/CartContext", async (orig) => {
  const real = await orig<typeof import("@/contexts/CartContext")>();
  return { ...real, useCart: () => (Object.keys(cartState.value).length ? cartState.value : real.useCart()), useOptionalCart: () => (Object.keys(cartState.value).length ? cartState.value : null) };
});

import AdminComboEditPage from "./_adminAuth.admin.combos.$id";
import ComboDetailPage from "./combos.$slug";
import CartPage from "./cart";
import { ComboBanner } from "@/components/combos/ComboBanner";
import { EditableCombo } from "@/components/combos/EditableCombo";
import { ComboApiError } from "@/services/comboApi";
import { adminComboApi, type AdminCombo } from "@/services/adminComboApi";
import { ApiError } from "@/services/adminApi";
import { reportAdminError } from "@/lib/adminErrorToast";
import { groupOrderLines, orderSavings, type ComboCard } from "@/lib/combos";
import { parseComboGroups } from "@/contexts/CartContext";

beforeEach(() => { cartState.value = { addCombo: vi.fn(), items: [], combos: [], refreshCart: vi.fn() }; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

const card = (over: Partial<ComboCard> = {}): ComboCard => ({ id: "c1", slug: "cafe", name: "Cafe starter", kind: null, size: "SMALL", pictureUrl: null, price: 900, saving: 100, percent: 10, version: 1, inStock: true, ...over });

function AllCombosStub() { const l = useLocation(); return <p data-testid="all-combos">{l.pathname}|{(l.state as { goneCombo?: string } | null)?.goneCombo ?? ""}</p>; }
describe("item 1: the page header does not add the combo as it started", () => {
  it("a card has Add the box, the header variant has none", () => {
    const items = [{ name: "Cup", packName: null, quantity: 1, replacementCount: 0 }, { name: "Lid", packName: null, quantity: 1, replacementCount: 0 }];
    const { rerender } = render(<MemoryRouter><ComboBanner card={card()} items={items} variant="card" /></MemoryRouter>);
    expect(screen.queryByTestId("banner-add")).not.toBeNull();
    rerender(<MemoryRouter><ComboBanner card={card()} items={items} variant="header" /></MemoryRouter>);
    expect(screen.queryByTestId("banner-add")).toBeNull();
  });
});

const adminCombo = (over: Record<string, unknown> = {}): AdminCombo => ({
  id: "c1", slug: "cafe", name: "Cafe pack", description: null, businessKindId: null, businessKindName: null, size: "SMALL", mode: "FIXED",
  percentOff: 10, startsAt: null, endsAt: null, status: "ON", hidden: false, pictureId: null, pictureCurrent: true,
  version: 7, largestPercent: 20, createdAt: "", updatedAt: "", items: [
    { id: "s1", productId: "a", productName: "Pan", packQuantity: 1, packName: null, quantity: 1, allowOversell: false, replacements: [] },
    { id: "s2", productId: "b", productName: "Tray", packQuantity: 1, packName: null, quantity: 1, allowOversell: false, replacements: [] },
  ], ...over,
} as unknown as AdminCombo);

function openAdmin(step = 1) {
  return render(<MemoryRouter initialEntries={[`/admin/combos/c1?step=${step}`]}><Routes><Route path="/admin/combos/:id" element={<AdminComboEditPage />} /></Routes></MemoryRouter>);
}
function stubAdmin(c: AdminCombo) {
  vi.spyOn(adminComboApi, "kinds").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "pictures").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "changes").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "neverList").mockResolvedValue([]);
  vi.spyOn(adminComboApi, "tryIt").mockResolvedValue({ largestPercent: 20, result: { sellable: true, lines: [] } as never });
  vi.spyOn(adminComboApi, "get").mockResolvedValue(c);
}
async function editName() {
  const name = await screen.findByLabelText("Name");
  fireEvent.change(name, { target: { value: "Cafe pack two" } });
}

describe("item 4: saving a live combo runs the step checks first", () => {
  it("one product is refused in words and nothing is sent", async () => {
    stubAdmin(adminCombo({ items: [adminCombo().items[0]] }));
    const update = vi.spyOn(adminComboApi, "update");
    openAdmin(1);
    await editName();
    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith("A combo needs at least two products."));
    expect(update).not.toHaveBeenCalled();
  });
  it("an end before the start is refused", async () => {
    stubAdmin(adminCombo({ startsAt: "2026-12-20T10:00:00Z", endsAt: "2026-12-10T10:00:00Z" }));
    const update = vi.spyOn(adminComboApi, "update");
    openAdmin(1);
    await editName();
    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith("The end must be after the start."));
    expect(update).not.toHaveBeenCalled();
  });
});

describe("item 6: the products step note", () => {
  it("is shown for a fixed combo", async () => {
    stubAdmin(adminCombo());
    openAdmin(2);
    expect(await screen.findByTestId("fixed-products-note")).toBeTruthy();
  });
  it("is not shown for a changeable combo", async () => {
    stubAdmin(adminCombo({ mode: "FLEXIBLE", minValue: 500 }));
    openAdmin(2);
    await screen.findByText(/Pan/);
    expect(screen.queryByTestId("fixed-products-note")).toBeNull();
  });
});

describe("item 7: customer order words", () => {
  it("groups under the combo name and falls back to Combo", () => {
    const g = groupOrderLines([{ orderComboId: "o1", comboName: "Cafe starter" }, { orderComboId: "o2", comboName: null }, {}]);
    expect(g.map((x) => x.combo?.name ?? null)).toEqual(["Cafe starter", "Combo", null]);
  });
  it("Combo saving comes only from the store's comboSaving, never from points or a promo", () => {
    const items = [{ orderComboId: "o1", comboDiscount: 30 }, { orderComboId: "o1", comboDiscount: 20 }];
    expect(orderSavings({ subtotal: 1000, shippingFee: 0, total: 900, discount: 100, comboSaving: 50 }, items)).toMatchObject({ comboSaving: 50, other: 50 });
    expect(orderSavings({ subtotal: 1000, shippingFee: 0, total: 900, discount: 100 }, [{ orderComboId: "o1" }])).toMatchObject({ comboSaving: 0, other: 100 });
    expect(orderSavings({ subtotal: 1000, shippingFee: 0, total: 900, discount: 100, comboSaving: 0 }, items)).toMatchObject({ comboSaving: 0, other: 100 });
  });
});

describe("item 8: ordinary refusals on staff screens", () => {
  const refusal = (status: number) => new ApiError({ status, message: "The percent is above the largest allowed (20%)." } as never);
  it("show the store's sentence alone, with no developer button", () => {
    reportAdminError(refusal(400), "Could not save the combo");
    const [text, opts] = toastMock.error.mock.calls[0];
    expect(text).toBe("The percent is above the largest allowed (20%).");
    expect(JSON.stringify(opts)).not.toMatch(/unexpected|Forward/i);
    expect((opts as { action?: unknown }).action).toBeUndefined();
  });
  it("409 and 422 too, while a 500 still offers the developer report", () => {
    reportAdminError(refusal(409), "x"); reportAdminError(refusal(422), "x"); reportAdminError(refusal(500), "x");
    expect(toastMock.error.mock.calls[0][0]).toContain("percent");
    expect(toastMock.error.mock.calls[1][0]).toContain("percent");
    expect((toastMock.error.mock.calls[2][1] as { action?: unknown }).action).toBeDefined();
  });
});

describe("item 9: two people editing", () => {
  it("sends the version it loaded", async () => {
    stubAdmin(adminCombo());
    const update = vi.spyOn(adminComboApi, "update").mockResolvedValue(adminCombo({ version: 8 }));
    openAdmin(1);
    await editName();
    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0][1]).toMatchObject({ version: 7 });
  });
  it("shows the store's sentence with a Reload button on COMBO_EDITED_ELSEWHERE", async () => {
    stubAdmin(adminCombo());
    const msg = "Someone else changed this combo while you were editing. Reload to see their changes.";
    vi.spyOn(adminComboApi, "update").mockRejectedValue(new ApiError({ status: 409, code: "COMBO_EDITED_ELSEWHERE", message: msg } as never));
    openAdmin(1);
    await editName();
    fireEvent.click(await screen.findByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    const [text, opts] = toastMock.error.mock.calls[0];
    expect(text).toBe(msg);
    expect((opts as { action: { label: string } }).action.label).toBe("Reload");
  });
});

describe("item 10: cart combo changed by staff", () => {
  const group = (over: Record<string, unknown>) => ({ id: "g1", comboId: "c1", slug: "cafe", name: "Cafe starter", pictureUrl: null, revision: 1, comboVersion: 1, offerChanged: false, available: false, unavailableReason: null, unavailableMessage: null, leftOut: [], result: null,
    lines: [{ id: "l1", productId: "p1", productName: "Cup", primaryImageUrl: "", quantity: 1, lineTotal: 100, comboItemId: "i1", purchasable: true }], ...over });
  const showCart = (g: unknown) => {
    cartState.value = { items: [], comboTotal: 100, cartTotal: 100, cartLoading: false, refreshCart: () => {}, replaceComboLines: () => {}, removeCombo: () => {}, updateQuantity: () => {}, removeItem: () => {}, combos: [g] };
    api.detail.mockResolvedValue(null);
    render(<MemoryRouter><CartPage /></MemoryRouter>);
  };
  it("reads the group text from unavailableMessage", () => {
    expect(parseComboGroups({ combos: [{ id: "g", unavailableMessage: "This combo was changed. Remove it and add it again." }] })[0].unavailableMessage).toBe("This combo was changed. Remove it and add it again.");
  });
  it("shows that message, not 'no longer on offer'", () => {
    showCart(group({ unavailableMessage: "This combo was changed. Remove it and add it again." }));
    expect(screen.getByText("This combo was changed. Remove it and add it again.")).toBeTruthy();
    expect(screen.queryByText(/no longer on offer/)).toBeNull();
  });
  it("still says no longer on offer when the combo is really off", () => {
    showCart(group({ unavailableMessage: null }));
    expect(screen.getByText(/no longer on offer/)).toBeTruthy();
  });
});

describe("item 11: greyed Add to cart for stock", () => {
  const detail = {
    combo: { ...card(), editable: true, lowestValue: 500, fromValue: 500 }, description: null, startsAt: null, endsAt: null, rules: [],
    items: [
      { comboItemId: "i1", productId: "p1", productName: "Cup", imageUrl: null, packQuantity: 1, packName: null, quantity: 2, unitPrice: 300, lineTotal: 600, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
      { comboItemId: "i2", productId: "p2", productName: "Lid", imageUrl: null, packQuantity: 1, packName: null, quantity: 1, unitPrice: 300, lineTotal: 300, packSold: true, inStock: true, needsSwap: false, inStockReplacements: [] },
    ],
  };
  const open = (answer: Record<string, unknown>) => {
    cartState.value = { addCombo: vi.fn(), replaceComboLines: vi.fn(), cartId: null, combos: [] };
    api.price.mockResolvedValue({ result: { sellable: false, lines: [], unavailableProducts: [], normalTotal: 900, totalToPay: 800 }, answer: { canBuy: false, ...answer }, canBuy: false, ...answer });
    return render(<MemoryRouter><EditableCombo detail={detail as never} slug="cafe" cartId={null} /></MemoryRouter>);
  };
  it("shows the store's reason", async () => {
    open({ reason: "Some products are not in stock in these amounts. Lower an amount or pick another product." });
    expect((await screen.findByTestId("edit-message")).textContent).toContain("not in stock in these amounts");
  });
  it("uses plain words with no numbers when the store sends none", async () => {
    open({});
    const m = (await screen.findByTestId("edit-message")).textContent ?? "";
    expect(m).toContain("not in stock");
    expect(m).not.toMatch(/\d/);
  });
});

describe("item 12: combo page errors", () => {
  const open = () => render(<MemoryRouter initialEntries={["/combos/cafe"]}><Routes><Route path="/combos/:slug" element={<ComboDetailPage />} /><Route path="/combos" element={<AllCombosStub />} /></Routes></MemoryRouter>);
  it("a store error (500) says Try again, not 'not available', and retries", async () => {
    api.detail.mockRejectedValueOnce(new ComboApiError(500, "boom")).mockRejectedValue(new ComboApiError(500, "boom"));
    open();
    const btn = await screen.findByRole("button", { name: "Try again" });
    expect(screen.queryByText("This combo is not available")).toBeNull();
    fireEvent.click(btn);
    await waitFor(() => expect(api.detail).toHaveBeenCalledTimes(2));
  });
  it("no answer at all is also Try again", async () => {
    api.detail.mockRejectedValue(new ComboApiError(0, "Network down"));
    open();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
  it("404 and 410 still mean gone", async () => {
    api.detail.mockRejectedValue(new ComboApiError(404, "Combo not found: cafe"));
    open();
    expect((await screen.findByTestId("all-combos")).textContent).toBe("/combos|MISSING");
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("item 3: restaurant refusal shown as is", () => {
  it("the store's sentence reaches the customer unchanged", async () => {
    const msg = "Combos are not available on restaurant accounts yet. Ask your Moments salesperson.";
    const { CartProvider, useCart } = await import("@/contexts/CartContext");
    cartState.value = {};
    api.cartAdd.mockRejectedValue(new ComboApiError(400, msg, { code: "COMBO_NOT_FOR_RESTAURANT_ACCOUNTS" }));
    let ctx!: ReturnType<typeof useCart>;
    function Probe() { ctx = useCart(); return null; }
    const { act } = await import("@testing-library/react");
    render(<CartProvider><Probe /></CartProvider>);
    let out!: Awaited<ReturnType<typeof ctx.addCombo>>;
    await act(async () => { out = await ctx.addCombo("cafe"); });
    expect(out).toMatchObject({ ok: false, message: msg });
  });
});

describe("item 13: share proxy timeouts", () => {
  it("the combo share location gives up fast on a hung store", async () => {
    const { readFileSync } = await import("node:fs");
    const conf = readFileSync("deploy/shop-nginx/default.conf", "utf8");
    const block = conf.slice(conf.indexOf("__combo_share"));
    expect(block).toMatch(/proxy_connect_timeout 3s;/);
    expect(block).toMatch(/proxy_send_timeout 5s;/);
    expect(block).toMatch(/proxy_read_timeout 5s;/);
  });
});
