/**
 * Kenyan mobile numbers at checkout. Safaricom uses both 07 and 01 numbers and M-Pesa works on
 * either. The store API checks the same rule (KenyanPhone.java), so change both together.
 */
export function normalizePhone(p: string): string {
  const digits = p.replace(/\D/g, "");
  // "+254 0712…": country code typed in front of the local number, leading 0 and all.
  if (digits.startsWith("2540")) return `+254${digits.slice(4)}`;
  if (digits.startsWith("254")) return `+${digits}`;
  if (digits.startsWith("0")) return `+254${digits.slice(1)}`;
  if (digits.startsWith("7") || digits.startsWith("1")) return `+254${digits}`;
  return `+${digits}`;
}

export function isValidKenyanPhone(p: string): boolean {
  return /^\+254[17]\d{8}$/.test(normalizePhone(p));
}

/**
 * What the M-Pesa box should hold once the customer has confirmed the number for TumaBoda's rider.
 *
 * The rider number is used when the M-Pesa box has no usable number yet, or still holds the rider
 * number we copied last time (they went back and corrected it). A different, complete number the
 * customer chose to pay from is left alone.
 */
export function carryRiderPhone(mpesa: string, rider: string, lastCarried: string | null): string {
  if (!isValidKenyanPhone(rider)) return mpesa;
  if (!isValidKenyanPhone(mpesa) || mpesa === lastCarried) return rider.trim();
  return mpesa;
}
