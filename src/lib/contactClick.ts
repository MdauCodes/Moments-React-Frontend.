// Tells the store that a visitor tapped WhatsApp, a phone number or "Get directions", with the visitor's session id, so the
// tap counts for the advert or search that brought them. Nothing here may delay or block the tap.
// A tap the store did not get is kept in the browser and sent again later with the same code (retries count nothing else).
import { apiFetch, getSessionId } from "@/config/api";
import type { TapAbout } from "@/lib/tapContext";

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

type Kind = "WHATSAPP" | "CALL" | "DIRECTIONS";

interface QueuedTap {
  code: string;
  kind: Kind;
  path: string;
  /** When it was tapped. */
  at: number;
  tries: number;
  /** The visit's session id at the tap. */
  sid?: string;
  about?: TapAbout;
}

const URL_PATH = "/api/v1/public/marketing/contact-click";
const QUEUE_KEY = "mpk_tap_queue";
const MAX_QUEUE = 20;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_TRIES = 5;
const TIMEOUT_MS = 15000;
/** Coming back to the page often must not use up the tries. */
const MIN_GAP_MS = 60 * 1000;

/** Codes being sent from this tab right now: a retry round leaves them alone. */
const inFlight = new Set<string>();
let flushing = false;
let lastFailure = 0;

function readQueue(): QueuedTap[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(QUEUE_KEY) ?? "[]");
    if (!Array.isArray(list)) return [];
    const oldest = Date.now() - MAX_AGE_MS;
    return list.filter((t): t is QueuedTap => !!t && typeof t.code === "string" && t.at >= oldest);
  } catch {
    return [];
  }
}

function writeQueue(list: QueuedTap[]): void {
  try {
    if (list.length) window.localStorage.setItem(QUEUE_KEY, JSON.stringify(list.slice(-MAX_QUEUE)));
    else window.localStorage.removeItem(QUEUE_KEY);
  } catch {
    /* blocked or full storage: the tap is only sent once */
  }
}

// Always from a fresh read, so another tap or tab is not overwritten.
const forget = (code: string) => writeQueue(readQueue().filter((t) => t.code !== code));

/** True when the store should be asked again later. */
async function send(tap: QueuedTap, retry: boolean): Promise<boolean> {
  let timer: number | undefined;
  try {
    const json = {
      kind: tap.kind,
      code: tap.code,
      path: tap.path,
      ...(retry
        ? { ageSeconds: Math.min(86400, Math.max(0, Math.round((Date.now() - tap.at) / 1000))) }
        : {}),
      ...(tap.about ? { about: tap.about } : {}),
    };
    let init: Parameters<typeof apiFetch>[1];
    if (retry) {
      const abort = new AbortController();
      timer = window.setTimeout(() => abort.abort(), TIMEOUT_MS);
      init = {
        method: "POST",
        ...(tap.sid ? { headers: { "X-Session-Id": tap.sid } } : { session: true }),
        signal: abort.signal,
        json,
      };
    } else {
      // Survives the page being left, without holding anything up.
      init = { method: "POST", session: true, keepalive: true, json };
    }
    const res = await apiFetch(URL_PATH, init);
    return res?.status === 429 || res?.status >= 500;
  } catch {
    return true;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Every tap needs a code; only a WhatsApp code is ever shown to anyone. */
export function postContactClick(
  kind: Kind,
  pathname: string,
  code = newRefCode(),
  about?: TapAbout,
): void {
  try {
    let sid: string | undefined;
    try {
      sid = getSessionId() || undefined;
    } catch {
      /* sent without it being remembered */
    }
    const tap: QueuedTap = {
      code,
      kind,
      // The confirm page address holds a private token: never send or keep it.
      path: pathname.startsWith("/confirm") ? "/confirm" : pathname.slice(0, 500),
      at: Date.now(),
      tries: 1,
      sid,
      about,
    };
    writeQueue([...readQueue(), tap]);
    inFlight.add(code);
    void send(tap, false)
      .then((keep) => {
        if (!keep) forget(code);
      })
      .finally(() => inFlight.delete(code));
  } catch {
    /* counting must never get in the way */
  }
}

async function retryRound(): Promise<void> {
  for (const { code } of readQueue()) {
    if (inFlight.has(code)) continue;
    const queue = readQueue();
    const tap = queue.find((t) => t.code === code);
    if (!tap) continue;
    if (tap.tries >= MAX_TRIES) {
      forget(code);
      continue;
    }
    tap.tries += 1;
    writeQueue(queue);
    const keep = await send(tap, true);
    if (!keep || tap.tries >= MAX_TRIES) forget(code);
    // The store or the network is struggling: leave the rest for the next round.
    if (keep) {
      lastFailure = Date.now();
      break;
    }
  }
}

/** Sends what is waiting, one at a time; only one round runs at once, across tabs where the browser can tell. */
export async function flushTapQueue(): Promise<void> {
  if (flushing || navigator.onLine === false || Math.abs(Date.now() - lastFailure) < MIN_GAP_MS) return;
  flushing = true;
  try {
    if (navigator.locks?.request) {
      await navigator.locks.request(QUEUE_KEY, { ifAvailable: true }, async (lock) => {
        if (lock) await retryRound();
      });
    } else {
      await retryRound();
    }
  } catch {
    /* try again another time */
  } finally {
    flushing = false;
  }
}

/** Retries on app load, when the connection returns and when the page is looked at again. Returns how to remove it. */
export function installTapRetry(): () => void {
  const flush = () => void flushTapQueue();
  const onVisible = () => {
    if (document.visibilityState === "visible") flush();
  };
  const onOnline = () => {
    lastFailure = 0; // the reason for waiting is gone
    flush();
  };
  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  flush();
  return () => {
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
