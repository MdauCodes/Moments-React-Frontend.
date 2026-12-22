// Ties a WhatsApp chat to the visit it came from. When a visitor on a public page opens a chat with
// one of our numbers, the message gets " (Ref: XXXXXX)" and the store is told the code with the
// visitor's session id. Staff type the code into the order window and the order keeps its channel.
// Opening the chat always comes first: nothing here may delay or block it.
import { apiFetch } from "@/config/api";
import { googleConversion } from "@/lib/googleConversions";

/** No 0, 1, I, L, O or U: they are easy to misread aloud or retype. */
export const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const REF_LENGTH = 6;
const REF_IN_TEXT = /\s*\(Ref: [A-Z0-9]{6}\)/g;
/** Staff screens never add a code. /combos-test is a staff page too. */
const STAFF_PREFIXES = ["/admin", "/staff", "/combos-test"];

export function newRefCode(): string {
  // Reject the top of the byte range so every letter is equally likely.
  const limit = 256 - (256 % REF_ALPHABET.length);
  let code = "";
  while (code.length < REF_LENGTH) {
    const bytes = new Uint8Array(REF_LENGTH * 2);
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < limit && code.length < REF_LENGTH) code += REF_ALPHABET[b % REF_ALPHABET.length];
    }
  }
  return code;
}

/** What staff typed or pasted ("(Ref: ab12cd)") as a clean code, or null when it is not one. */
export function parseRefCode(input: string): string | null {
  const upper = input.toUpperCase();
  // A pasted message or "(Ref: ...)" first; otherwise the whole input is the code (which may itself contain "REF").
  const code = /REF:\s*([A-Z0-9]{6})(?![A-Z0-9])/.exec(upper)?.[1] ?? upper.replace(/[\s()]/g, "");
  return code.length === REF_LENGTH && [...code].every((c) => REF_ALPHABET.includes(c)) ? code : null;
}

/** The link with a code added to its message, or null when it is not a chat with a number. */
export function addRef(href: string, code: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  // wa.me/?text=... is "share with someone", not a chat with us.
  if (url.hostname !== "wa.me" || !/^\/\+?\d{6,}\/?$/.test(url.pathname)) return null;
  const text = (url.searchParams.get("text") ?? "").replace(REF_IN_TEXT, "");
  return `${url.origin}${url.pathname}?text=${encodeURIComponent(`${text} (Ref: ${code})`.trim())}`;
}

function postContactClick(code: string, pathname: string): void {
  try {
    void apiFetch("/api/v1/public/marketing/contact-click", {
      method: "POST",
      session: true,
      // Survives the page being left, without holding anything up.
      keepalive: true,
      // The confirm page address holds a private token: never send it.
      json: { kind: "WHATSAPP", code, path: pathname.startsWith("/confirm") ? "/confirm" : pathname.slice(0, 500) },
    }).catch(() => {});
  } catch {
    /* counting must never stop the chat opening */
  }
}

/** The address to open for a WhatsApp link: with a code when it counts, otherwise unchanged. */
export function trackedWhatsAppHref(href: string): string {
  try {
    const pathname = window.location.pathname;
    if (STAFF_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return href;
    const code = newRefCode();
    const tracked = addRef(href, code);
    if (!tracked) return href;
    postContactClick(code, pathname);
    googleConversion("whatsapp");
    return tracked;
  } catch {
    return href;
  }
}

/** For the places that open the chat from code instead of a link. */
export function openWhatsApp(href: string, features?: string): void {
  window.open(trackedWhatsAppHref(href), "_blank", features);
}

/** One capture-phase listener for every wa.me link on the page. Returns how to remove it. */
export function installWhatsAppRefs(doc: Document = document): () => void {
  const onClick = (e: Event) => {
    // auxclick also fires for the right button, which only opens the menu.
    if (e.type === "auxclick" && (e as MouseEvent).button !== 1) return;
    const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!link) return;
    const next = trackedWhatsAppHref(link.href);
    if (next !== link.href) link.href = next;
  };
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("auxclick", onClick, true);
  return () => {
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("auxclick", onClick, true);
  };
}
