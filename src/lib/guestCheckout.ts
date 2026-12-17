const key = "mpk_guest_checkout_details_v1";

export function forgetGuest() {
  localStorage.removeItem(key);
}

export function rememberCheckout(details: object) {
  localStorage.setItem(key, JSON.stringify({ ...details, expiresAt: Date.now() + 30 * 86400000 }));
}

export function readGuest<T>(): T | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const saved = JSON.parse(raw);
  // Older records had no explicit consent or expiration.
  if (!Number.isFinite(saved?.expiresAt) || saved.expiresAt <= Date.now()) {
    forgetGuest();
    return null;
  }
  return saved;
}

export function riderNumber(saved: { tumabodaPhone?: string; phone?: string }) {
  return saved.tumabodaPhone || saved.phone || "";
}
