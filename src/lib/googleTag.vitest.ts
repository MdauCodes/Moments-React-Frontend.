import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONSENT_KEY } from "@/lib/cookieConsent";

// googleTag keeps a module-level "started" flag, so each test loads a fresh copy.
async function load() {
  vi.resetModules();
  return import("@/lib/googleTag");
}

const commands = () =>
  (window.dataLayer ?? []).map((e) => (e && typeof (e as { length?: number }).length === "number" ? Array.from(e as ArrayLike<unknown>) : e));

beforeEach(() => {
  window.dataLayer = undefined;
  window.gtag = undefined;
  window.localStorage.clear();
  window.localStorage.setItem("mpk_google_tag_debug", "1");
  document.head.innerHTML = "";
});

describe("Google Consent Mode v2", () => {
  it("loads before any choice: default denied comes first, then gtm.js", async () => {
    const g = await load();
    g.startGoogleTag();
    const c = commands();
    expect(c[0]).toEqual([
      "consent",
      "default",
      { ad_storage: "denied", analytics_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", wait_for_update: 500 },
    ]);
    expect(c.some((x) => Array.isArray(x) && x[1] === "update")).toBe(false);
    const start = c.findIndex((x) => (x as { event?: string }).event === "gtm.js");
    expect(start).toBeGreaterThan(0);
    expect(document.querySelector('script[src*="googletagmanager.com/gtm.js"]')).not.toBeNull();
  });

  it("a stored 'accepted' choice updates to granted after default and before gtm.js", async () => {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice: "accepted" }));
    const g = await load();
    g.startGoogleTag();
    const c = commands();
    const def = c.findIndex((x) => Array.isArray(x) && x[1] === "default");
    const upd = c.findIndex((x) => Array.isArray(x) && x[1] === "update");
    const start = c.findIndex((x) => (x as { event?: string }).event === "gtm.js");
    expect(def).toBe(0);
    expect(upd).toBeGreaterThan(def);
    expect(upd).toBeLessThan(start);
    expect((c[upd] as unknown[])[2]).toEqual({
      ad_storage: "granted", analytics_storage: "granted", ad_user_data: "granted", ad_personalization: "granted",
    });
  });

  it("'Only essentials' stays denied; 'Accept all' later sends update granted", async () => {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice: "rejected" }));
    const g = await load();
    g.startGoogleTag();
    expect(commands().some((x) => Array.isArray(x) && x[1] === "update")).toBe(false);
    g.grantGoogleConsent();
    const last = commands().filter((x) => Array.isArray(x) && x[1] === "update");
    expect(last).toHaveLength(1);
  });

  it("starts only once and still reports virtual page views", async () => {
    const g = await load();
    g.startGoogleTag();
    g.startGoogleTag();
    expect(document.querySelectorAll('script[src*="gtm.js"]')).toHaveLength(1);
    g.trackGooglePageView("/products");
    expect(commands().some((x) => (x as { event?: string }).event === "virtual_page_view")).toBe(true);
  });

  it("does nothing on an unlisted host without the debug flag", async () => {
    window.localStorage.clear();
    const g = await load();
    g.startGoogleTag();
    expect(window.dataLayer).toBeUndefined();
  });
});
