import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, configure, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from "react-router-dom";

const api = vi.hoisted(() => ({
  getIndustries: vi.fn(), getSegments: vi.fn(), getCategories: vi.fn(), getSubcategories: vi.fn(), getTags: vi.fn(),
  getPopularSubcategories: vi.fn(), getRecommendedSubcategories: vi.fn(), getDiversifiedProducts: vi.fn(), getProducts: vi.fn(), searchProducts: vi.fn(),
}));
const list = vi.hoisted(() => vi.fn());
vi.mock("@/services/api", () => ({ api }));
vi.mock("@/services/comboApi", () => ({ comboApi: { list: (...a: unknown[]) => list(...a) } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false }) }));
vi.mock("@/components/SiteLayout", () => ({ SiteLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/RewardDeliveryBanners", () => ({ RewardDeliveryBanners: () => null, REWARD_BANNER_SPACER_CLASS: "" }));
vi.mock("@/components/ProductCard", () => ({ ProductCard: ({ product }: { product: { name: string } }) => <p data-testid="card">{product.name}</p> }));
vi.mock("@/components/ProductCardSkeleton", () => ({ ProductCardSkeleton: () => null }));
vi.mock("@/components/ConfiguratorModal", () => ({ ConfiguratorModal: () => null }));
vi.mock("@/components/SearchCommand", () => ({ SearchCommand: () => null }));

import ProductsPage from "./products.index";

const products = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, slug: `${prefix}${i}`, name: `${prefix} ${i}`, stock: 999, basePrice: 10 }));
const combo = (i: number, name = `Trade ${i}`) => ({
  id: `c${i}`, slug: `combo-${i}`, name, kind: null, size: "SMALL", pictureUrl: null, price: 1000 + i, percent: 3, version: 1, inStock: true,
  itemsPreview: [{ name: "Clear cup", packName: null, quantity: 1, replacementCount: 0, lineTotal: 10 }],
});

let intersect: () => void = () => {};
let go: NavigateFunction;
function Where() {
  go = useNavigate();
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const show = (at: string) => render(<MemoryRouter initialEntries={[at]}><ProductsPage /><Where /></MemoryRouter>);
const where = () => screen.getByTestId("where").textContent;
const comboLinks = () => Array.from(document.querySelectorAll('a[href^="/combos/"]')).map((a) => a.getAttribute("href"));
const cards = () => screen.queryAllByTestId("card").map((c) => c.textContent);
const pause = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const pageCalls = (page: number) => api.getDiversifiedProducts.mock.calls.filter((c) => c[0].page === page).length;

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class {
    constructor(cb: (e: { isIntersecting: boolean }[]) => void) { intersect = () => cb([{ isIntersecting: true }]); }
    observe() {}
    disconnect() {}
  });
  window.scrollTo = () => {};
  for (const f of Object.values(api)) f.mockReset().mockResolvedValue([]);
  api.getDiversifiedProducts.mockImplementation(async ({ page }: { page?: number }) => (page === undefined ? [] : products(`page${page}`, page === 0 ? 20 : 5)));
  api.searchProducts.mockImplementation(async (term: string) => products(term, 2));
  list.mockReset().mockResolvedValue([1, 2, 3, 4].map((i) => combo(i)));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

// findBy waits longer than usual: the page debounces, and a busy PC is slow
configure({ asyncUtilTimeout: 5000 });

describe("/products search", () => {
  it("starts paging again after a search, so no page is added twice", async () => {
    show("/products");
    await waitFor(() => expect(cards()).toHaveLength(20));
    // a browser reports the bottom again when the page starts watching; the page may not be watching yet here
    await waitFor(() => { act(() => intersect()); expect(pageCalls(1)).toBe(1); });
    act(() => { void go("/products?q=cup"); });
    await screen.findByText("cup 0");
    const before = pageCalls(0);
    act(() => { void go(-1); });
    await waitFor(() => expect(cards()).toContain("page0 0"));
    await pause(100);
    expect(pageCalls(0)).toBe(before + 1);
    expect(pageCalls(1)).toBe(1);
    expect(cards()).toHaveLength(20);
    expect(new Set(cards()).size).toBe(20);
  });

  it("keeps Forward after Back to another search", async () => {
    show("/products?q=cup");
    await screen.findByText("cup 0");
    act(() => { void go("/products?q=lid"); });
    await screen.findByText("lid 0");
    act(() => { void go(-1); });
    await screen.findByText("cup 0");
    await pause(400);
    act(() => { void go(1); });
    await screen.findByText("lid 0");
    expect(where()).toBe("/products?q=lid");
  });

  it("adds no history entry of its own, so one Back leaves the page", async () => {
    render(<MemoryRouter initialEntries={["/before", "/products?q=cup"]} initialIndex={1}><ProductsPage /><Where /></MemoryRouter>);
    await screen.findByText("cup 0");
    await pause(600);
    act(() => { void go(-1); });
    expect(where()).toBe("/before");
  });

  it("asks for up to 60 products", async () => {
    show("/products?q=cup");
    await screen.findByText("cup 0");
    expect(api.searchProducts).toHaveBeenCalledWith("cup", 60);
  });

  it("shows two combo rows, then all of them", async () => {
    show("/products?q=cup");
    await screen.findByRole("button", { name: "See all 4 combos" });
    expect(comboLinks()).toEqual(["/combos/combo-1", "/combos/combo-2"]);
    fireEvent.click(screen.getByRole("button", { name: "See all 4 combos" }));
    expect(comboLinks()).toHaveLength(4);
    expect(screen.queryByRole("button", { name: "See all 4 combos" })).toBeNull();
  });

  it("puts the best match above the products", async () => {
    list.mockResolvedValue([combo(1, "Juice Bar Starter Pack")]);
    show("/products?q=juice%20bar%20starter");
    await screen.findByText("Best match");
    const row = document.querySelector('a[href="/combos/combo-1"]')!;
    expect(row.compareDocumentPosition(screen.getAllByTestId("card")[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(comboLinks()).toHaveLength(1);
  });

  it("hides combos under Products only until Show combos is pressed", async () => {
    window.sessionStorage.setItem("moments.searchMode.v1", "products");
    show("/products?q=cup");
    fireEvent.click(await screen.findByRole("button", { name: "Show combos" }));
    expect(comboLinks()).toHaveLength(2);
  });
});
