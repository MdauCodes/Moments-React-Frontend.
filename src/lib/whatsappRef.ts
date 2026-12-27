// Ties a WhatsApp chat to the visit it came from. When a visitor on a public page opens a chat with
// one of our numbers, the message gets " (Ref: XXXXXX)" and the store is told the code with the
// visitor's session id. Staff type the code into the order window and the order keeps its channel.
// Opening the chat always comes first: nothing here may delay or block it.
import { REF_ALPHABET, REF_LENGTH, newRefCode, postContactClick } from "@/lib/contactClick";
import { googleConversion } from "@/lib/googleConversions";
import { isTrackedPath } from "@/lib/googleTag";
import { metaContact } from "@/lib/metaEvents";
import { ABOUT_ATTR, readTapAbout } from "@/lib/tapContext";

export { REF_ALPHABET, newRefCode };

const REF_IN_TEXT = /\s*\(Ref: [A-Z0-9]{6}\)/g;
/** Staff screens never add a code. /combos-test is a staff page too. */
const STAFF_PREFIXES = ["/admin", "/staff", "/combos-test"];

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

/** Counting one thing must not stop another, or lose the code from the message. */
function safely(count: () => void): void {
  try {
    count();
  } catch {
    /* ignore */
  }
}

/** The address to open for a WhatsApp link: with a code when it counts, otherwise unchanged. Every tap goes through
 *  here, so this is the only place a WhatsApp contact is counted. `about` is the link's own details, if it has any. */
export function trackedWhatsAppHref(href: string, about?: string | null): string {
  try {
    const pathname = window.location.pathname;
    if (STAFF_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return href;
    const code = newRefCode();
    const tracked = addRef(href, code);
    if (!tracked) return href;
    safely(() => postContactClick("WHATSAPP", pathname, code, readTapAbout(about)));
    safely(() => googleConversion("whatsapp"));
    safely(() => {
      if (isTrackedPath(pathname)) metaContact("whatsapp");
    });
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
    const next = trackedWhatsAppHref(link.href, link.getAttribute(ABOUT_ATTR));
    if (next !== link.href) link.href = next;
  };
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("auxclick", onClick, true);
  return () => {
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("auxclick", onClick, true);
  };
}
