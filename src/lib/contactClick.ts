// Tells the store that a visitor tapped WhatsApp, a phone number or "Get directions", with the visitor's session id, so the
// tap counts for the advert or search that brought them. Nothing here may delay or block the tap.
import { apiFetch } from "@/config/api";

/** No 0, 1, I, L, O or U: they are easy to misread aloud or retype. */
export const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const REF_LENGTH = 6;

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

/** Every tap needs a code; only a WhatsApp code is ever shown to anyone. */
export function postContactClick(
  kind: "WHATSAPP" | "CALL" | "DIRECTIONS",
  pathname: string,
  code = newRefCode(),
): void {
  try {
    void apiFetch("/api/v1/public/marketing/contact-click", {
      method: "POST",
      session: true,
      // Survives the page being left, without holding anything up.
      keepalive: true,
      // The confirm page address holds a private token: never send it.
      json: {
        kind,
        code,
        path: pathname.startsWith("/confirm") ? "/confirm" : pathname.slice(0, 500),
      },
    }).catch(() => {});
  } catch {
    /* counting must never get in the way */
  }
}
