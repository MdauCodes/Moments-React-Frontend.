import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn((..._a: any[]): Promise<unknown> => Promise.resolve({}));
vi.mock("@/config/api", () => ({ apiFetch: (...a: any[]) => apiFetch(...a) }));

import { REF_ALPHABET, addRef, installWhatsAppRefs, newRefCode, openWhatsApp, parseRefCode } from "./whatsappRef";

const REF = /\(Ref: ([23456789ABCDEFGHJKMNPQRSTVWXYZ]{6})\)/;
const textOf = (href: string) => new URL(href).searchParams.get("text") ?? "";

function link(href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.innerHTML = "<span>chat</span>";
  a.addEventListener("click", (e) => e.preventDefault()); // jsdom cannot navigate
  document.body.appendChild(a);
  return a;
}

let remove: () => void;
beforeEach(() => {
  apiFetch.mockClear();
  window.history.pushState({}, "", "/products/cup");
  remove = installWhatsAppRefs();
});
afterEach(() => {
  remove();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("reference codes", () => {
  it("makes 6 characters from the agreed alphabet", () => {
    expect(REF_ALPHABET).toBe("23456789ABCDEFGHJKMNPQRSTVWXYZ");
    for (let i = 0; i < 200; i += 1) {
      const code = newRefCode();
      expect(code).toHaveLength(6);
      expect([...code].every((c) => REF_ALPHABET.includes(c))).toBe(true);
    }
  });

  it("reads what staff paste", () => {
    expect(parseRefCode("(Ref: ab23cd)")).toBe("AB23CD");
    expect(parseRefCode("  ab23cd ")).toBe("AB23CD");
    expect(parseRefCode("REF234")).toBe("REF234");
    expect(parseRefCode("aref23")).toBe("AREF23");
    expect(parseRefCode("Hi, I want cups (Ref: ab23cd)")).toBe("AB23CD");
    expect(parseRefCode("ab01cd")).toBeNull();
    expect(parseRefCode("ab23")).toBeNull();
  });

  it("adds to the message, replaces an earlier code, and leaves share links alone", () => {
    const once = addRef("https://wa.me/254700000000?text=Hi%20there", "AAAAAA")!;
    expect(textOf(once)).toBe("Hi there (Ref: AAAAAA)");
    expect(textOf(addRef(once, "BBBBBB")!)).toBe("Hi there (Ref: BBBBBB)");
    expect(textOf(addRef("https://wa.me/+254700000000", "AAAAAA")!)).toBe("(Ref: AAAAAA)");
    expect(addRef("https://wa.me/?text=look", "AAAAAA")).toBeNull();
    expect(addRef("https://example.com/254700000000", "AAAAAA")).toBeNull();
  });
});

describe("click handler", () => {
  it("rewrites the link before it opens and posts the same code", () => {
    const a = link("https://wa.me/254700000000?text=Hi");
    a.querySelector("span")!.click();
    const code = REF.exec(textOf(a.href))![1];
    expect(apiFetch).toHaveBeenCalledWith("/api/v1/public/marketing/contact-click", {
      method: "POST",
      session: true,
      keepalive: true,
      json: { kind: "WHATSAPP", code, path: "/products/cup" },
    });
  });

  it("still changes the link when the post fails or throws", () => {
    apiFetch.mockImplementationOnce(() => Promise.reject(new Error("down")));
    const a = link("https://wa.me/254700000000?text=Hi");
    a.click();
    expect(textOf(a.href)).toMatch(REF);
    apiFetch.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    a.click();
    expect(textOf(a.href).match(/Ref:/g)).toHaveLength(1);
  });

  it("does nothing on staff pages or for share links", () => {
    const share = link("https://wa.me/?text=look");
    share.click();
    window.history.pushState({}, "", "/admin/tax-documents");
    const a = link("https://wa.me/254700000000?text=Hi");
    a.click();
    expect(textOf(a.href)).toBe("Hi");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("never sends the private token of a confirm page", () => {
    window.history.pushState({}, "", "/confirm/secret-token");
    link("https://wa.me/254700000000").click();
    expect(JSON.stringify(apiFetch.mock.calls)).not.toContain("secret-token");
  });

  it("opens the chat at once from code", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    apiFetch.mockImplementationOnce(() => new Promise(() => {}));
    openWhatsApp("https://wa.me/254700000000?text=Hi", "noopener");
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/Ref/), "_blank", "noopener");
  });
});
