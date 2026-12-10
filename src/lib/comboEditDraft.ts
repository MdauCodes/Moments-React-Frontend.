// Unsaved combo edits kept on this device, so a dropped connection, a reload or a closed tab never loses work
// (owner, 09 Dec 2026). One copy per combo ("new" for a combo not saved yet). Pure: the storage is passed in.

export interface KeptDraft<F> {
  form: F;
  /** The combo version the edits started from (null for a new combo). */
  baseVersion: number | null;
  /** When the copy was last written (ms since 1970). */
  savedAt: number;
  /** Save was pressed while offline: save by itself when the connection returns. */
  pendingSave?: boolean;
}

export interface DraftStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** A copy older than this is treated as forgotten and removed. */
export const DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

/** The id a copy is kept under: staff on one browser each get their own copies. No user id: the combo id alone. */
export const draftScope = (userId: string | null | undefined, comboId: string) => (userId ? `${userId}.${comboId}` : comboId);

export const draftKey = (comboId: string) => `moments.comboDraft.${comboId}`;

/** The browser's local storage, or null where there is none (private mode that refuses it, tests without it). */
export function browserStore(): DraftStore | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function keepDraft<F>(store: DraftStore | null, comboId: string, draft: KeptDraft<F>): boolean {
  if (!store) return false;
  try {
    store.setItem(draftKey(comboId), JSON.stringify(draft));
    return true;
  } catch {
    return false; // full or refused: the page still works, it just cannot keep a copy
  }
}

export function readDraft<F>(store: DraftStore | null, comboId: string, now: number = Date.now()): KeptDraft<F> | null {
  if (!store) return null;
  let raw: string | null = null;
  try { raw = store.getItem(draftKey(comboId)); } catch { return null; }
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as KeptDraft<F>;
    if (!d || typeof d !== "object" || d.form == null || typeof d.savedAt !== "number") throw new Error("bad");
    if (now - d.savedAt > DRAFT_MAX_AGE_MS) { dropDraft(store, comboId); return null; }
    return d;
  } catch {
    dropDraft(store, comboId);
    return null;
  }
}

export function dropDraft(store: DraftStore | null, comboId: string): void {
  if (!store) return;
  try { store.removeItem(draftKey(comboId)); } catch { /* nothing to do */ }
}

/** True when the kept copy says the same as the form on screen (nothing to offer back). */
export function sameForm(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** "today at 21:40" or "8 Dec at 21:40": when a kept copy was made, in plain words. */
export function keptWhen(savedAt: number, now: number = Date.now()): string {
  const d = new Date(savedAt);
  const time = d.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", hour12: false });
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay ? `today at ${time}` : `${d.toLocaleDateString("en-KE", { day: "numeric", month: "short" })} at ${time}`;
}

/** A failed request that looks like a lost connection rather than a refusal from the store. */
export function looksOffline(e: unknown, online: boolean = typeof navigator === "undefined" ? true : navigator.onLine): boolean {
  if (!online) return true;
  return e instanceof TypeError && /fetch|network|load failed/i.test(e.message);
}
