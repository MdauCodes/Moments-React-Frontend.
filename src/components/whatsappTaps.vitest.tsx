import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const apiFetch = vi.fn((..._a: any[]): Promise<any> => Promise.resolve({ status: 204 }));
vi.mock("@/config/api", () => ({ apiFetch: (...a: any[]) => apiFetch(...a), getSessionId: () => "session-1" }));
const metaContact = vi.fn();
const googleConversion = vi.fn();
vi.mock("@/lib/metaEvents", () => ({ metaContact: (c: string) => metaContact(c) }));
vi.mock("@/lib/googleConversions", () => ({ googleConversion: (k: string) => googleConversion(k) }));

import { flushTapQueue, installTapRetry, postContactClick } from "@/lib/contactClick";
import { aboutAttr, cleanAbout, useTapContext, type TapAbout } from "@/lib/tapContext";
import { installWhatsAppRefs, openWhatsApp, trackedWhatsAppHref } from "@/lib/whatsappRef";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";

const CHAT = "https://wa.me/254700000000?text=Hi";
const QUEUE = "mpk_tap_queue";
const body = (n = 0) => (apiFetch.mock.calls[n][1] as { json: any }).json;
const queued = () => JSON.parse(window.localStorage.getItem(QUEUE) ?? "[]");
const settle = () => new Promise((r) => setTimeout(r, 0));

let remove: () => void;
beforeEach(() => {
  apiFetch.mockReset();
  apiFetch.mockImplementation(() => Promise.resolve({ status: 204 }));
  metaContact.mockClear();
  googleConversion.mockClear();
  window.localStorage.clear();
  window.history.pushState({}, "", "/products/cup");
  remove = installWhatsAppRefs();
});
afterEach(async () => {
  await settle();
  cleanup();
  remove();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function tap(href: string, attrs: Record<string, string> = {}) {
  const a = document.createElement("a");
  a.href = href;
  Object.entries(attrs).forEach(([k, v]) => a.setAttribute(k, v));
  a.addEventListener("click", (e) => e.preventDefault());
  document.body.appendChild(a);
  a.click();
  return a;
}

describe("one Meta Contact per WhatsApp tap", () => {
  it("counts once for a link, once for openWhatsApp and once for the float", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    tap(CHAT);
    expect(metaContact.mock.calls).toEqual([["whatsapp"]]);
    openWhatsApp(CHAT);
    expect(metaContact).toHaveBeenCalledTimes(2);
    render(<WhatsAppFloat />);
    fireEvent.click(screen.getByRole("button", { name: "Chat with us on WhatsApp" }));
    expect(metaContact).toHaveBeenCalledTimes(3);
    expect(apiFetch).toHaveBeenCalledTimes(3);
  });

  it.each(["/confirm/secret", "/admin/orders", "/staff", "/combos-test"])("counts none on %s", (path) => {
    window.history.pushState({}, "", path);
    tap(CHAT);
    expect(metaContact).not.toHaveBeenCalled();
  });

  it("counts none for a share link", () => {
    tap("https://wa.me/?text=look");
    expect(metaContact).not.toHaveBeenCalled();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("still adds the code when counting throws", () => {
    googleConversion.mockImplementationOnce(() => {
      throw new Error("x");
    });
    metaContact.mockImplementationOnce(() => {
      throw new Error("x");
    });
    expect(trackedWhatsAppHref(CHAT)).toContain("Ref");
  });
});

const PAGE: TapAbout = { source: "PRODUCT", items: [{ productId: "p1", tierId: null, packQuantity: 1, quantity: 5 }] };

function Page({ get }: { get: () => TapAbout | null }) {
  useTapContext(get);
  return null;
}

describe("what the tap was about", () => {
  it("sends the page's answer while it is mounted, read at tap time", () => {
    let quantity = 5;
    const view = render(<Page get={() => ({ ...PAGE, items: [{ ...PAGE.items![0], quantity }] })} />);
    quantity = 9;
    tap(CHAT);
    expect(body().about.items[0].quantity).toBe(9);
    view.unmount();
    tap(CHAT);
    expect(body(1)).not.toHaveProperty("about");
  });

  it("lets a link's own answer win, and falls back when it is unreadable", () => {
    render(<Page get={() => PAGE} />);
    const own: TapAbout = { source: "COMBO", combos: [{ slug: "feast" }] };
    tap(CHAT, aboutAttr(own));
    expect(body().about).toEqual(own);
    tap(CHAT, { "data-tap-about": "{oops" });
    expect(body(1).about).toEqual(PAGE);
  });

  it("opens the chat with a code when the getter throws", () => {
    render(
      <Page
        get={() => {
          throw new Error("broken");
        }}
      />,
    );
    const a = tap(CHAT);
    expect(a.href).toContain("Ref");
    expect(body().code).toHaveLength(6);
    expect(body()).not.toHaveProperty("about");
  });

  it("keeps only the agreed fields, and one more than the limits so the store sees that something is missing", () => {
    const item = { productId: "p", tierId: "tier-0", quantity: 1, name: "Cup", price: 9 };
    const clean = cleanAbout({
      source: "CART",
      note: "x",
      items: [{ productId: "p", quantity: 100001 }, ...Array(45).fill(item)],
      combos: Array(12).fill({ slug: "s", name: "n", lines: Array(45).fill({ comboItemId: "", productId: "p", quantity: 2 }) }),
    })!;
    expect(clean.items).toHaveLength(41);
    // an amount that cannot be right goes as 0, never silently left out
    expect(clean.items![0]).toEqual({ productId: "p", tierId: null, packQuantity: 1, quantity: 0 });
    expect(clean.items![1]).toEqual({ productId: "p", tierId: null, packQuantity: 1, quantity: 1 });
    expect(clean.combos).toHaveLength(11);
    expect(clean.combos![0].lines).toHaveLength(41);
    expect(clean.combos![0].lines![0]).toEqual({ comboItemId: null, productId: "p", packQuantity: 1, quantity: 2 });
    expect(cleanAbout({ source: "CART", items: [], combos: [] })).toBeUndefined();
  });
});

describe("retries", () => {
  async function failFirst(answer: () => Promise<unknown>) {
    apiFetch.mockImplementationOnce(answer as () => Promise<any>);
    tap(CHAT);
    await settle();
  }

  it.each([
    ["a network error", () => Promise.reject(new Error("down"))],
    ["503", () => Promise.resolve({ status: 503 })],
    ["429", () => Promise.resolve({ status: 429 })],
  ])("sends again after %s, with the same code and the age, counting nothing twice", async (_, answer) => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    await failFirst(answer);
    expect(queued()).toHaveLength(1);
    now.mockReturnValue(1_090_000);
    await flushTapQueue();
    expect(body(1).code).toBe(body(0).code);
    expect(body(1).ageSeconds).toBe(90);
    expect(body(0)).not.toHaveProperty("ageSeconds");
    expect((apiFetch.mock.calls[1][1] as any).headers).toEqual({ "X-Session-Id": "session-1" });
    expect(queued()).toEqual([]);
    expect(metaContact).toHaveBeenCalledTimes(1);
    expect(googleConversion).toHaveBeenCalledTimes(1);
  });

  it.each([204, 400])("does not send again after %s", async (status) => {
    await failFirst(() => Promise.resolve({ status }));
    await flushTapQueue();
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(queued()).toEqual([]);
  });

  it("drops a tap older than a day", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    await failFirst(() => Promise.reject(new Error("down")));
    now.mockReturnValue(1_000_000 + 24 * 3600 * 1000 + 1);
    await flushTapQueue();
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it("uses no try while offline, or again within a minute", async () => {
    const now = vi.spyOn(Date, "now").mockReturnValue(5_000_000);
    apiFetch.mockImplementation(() => Promise.resolve({ status: 503 }));
    tap(CHAT);
    await settle();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    for (let i = 0; i < 6; i += 1) await flushTapQueue();
    expect(apiFetch).toHaveBeenCalledTimes(1);
    online.mockReturnValue(true);
    for (let i = 0; i < 6; i += 1) await flushTapQueue();
    expect(apiFetch).toHaveBeenCalledTimes(2);
    now.mockReturnValue(5_061_000);
    await flushTapQueue();
    expect(apiFetch).toHaveBeenCalledTimes(3);
  });

  it("gives up after five attempts", async () => {
    let clock = 9_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => clock);
    apiFetch.mockImplementation(() => Promise.resolve({ status: 503 }));
    tap(CHAT);
    await settle();
    for (let i = 0; i < 8; i += 1) {
      clock += 61_000;
      await flushTapQueue();
    }
    expect(apiFetch).toHaveBeenCalledTimes(5);
    expect(queued()).toEqual([]);
  });

  it("stops the round at the first failure and keeps at most twenty", async () => {
    apiFetch.mockImplementation(() => Promise.resolve({ status: 503 }));
    for (let i = 0; i < 23; i += 1) postContactClick("CALL", "/");
    await settle();
    expect(queued()).toHaveLength(20);
    apiFetch.mockClear();
    await flushTapQueue();
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it("never stores or sends the private part of a confirm page", async () => {
    apiFetch.mockImplementation(() => Promise.reject(new Error("down")));
    tap("https://wa.me/254700000000");
    window.history.pushState({}, "", "/confirm/secret-token");
    postContactClick("WHATSAPP", "/confirm/secret-token");
    await settle();
    expect(window.localStorage.getItem(QUEUE)).not.toContain("secret-token");
    expect(JSON.stringify(apiFetch.mock.calls)).not.toContain("secret-token");
  });

});

describe("blocked storage and a throwing fetch", () => {
  it("opens the chat and sends once", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(trackedWhatsAppHref(CHAT)).toContain("Ref");
    expect(apiFetch).toHaveBeenCalledTimes(1);
    await settle();
  });

  it("opens the chat when fetch throws at once", () => {
    apiFetch.mockImplementation(() => {
      throw new Error("boom");
    });
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    openWhatsApp(CHAT);
    expect(open.mock.calls[0][0]).toContain("Ref");
  });
});

describe("when retries run", () => {
  it("retries on load, when back online and when the page is shown, one round at a time", async () => {
    apiFetch.mockImplementationOnce(() => Promise.reject(new Error("down")));
    tap(CHAT);
    await settle();
    let release = () => {};
    apiFetch.mockImplementation(() => new Promise((r) => (release = () => r({ status: 204 }))));
    const uninstall = installTapRetry();
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();
    expect(apiFetch).toHaveBeenCalledTimes(2);
    uninstall();
    release();
  });
});
