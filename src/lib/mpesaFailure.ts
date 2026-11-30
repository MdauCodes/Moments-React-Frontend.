/**
 * Turns M-Pesa's own failure text (Daraja's ResultDesc / errorMessage, passed through by the
 * store API as-is) into a plain sentence telling the customer what happened and what to do.
 *
 * Safaricom's wording is matched loosely because the exact text varies a little between
 * channels ("Request cancelled by user" vs "Request Cancelled by user."). Returns null when the
 * text is not one we recognise, so the caller can show M-Pesa's own words instead.
 */
const RULES: Array<[RegExp, string]> = [
  [
    /cancel/i,
    "The M-Pesa prompt was cancelled on the phone. Tap Try again and enter your M-Pesa PIN when the prompt appears.",
  ],
  [
    /insufficient|balance is insufficient|not enough/i,
    "There wasn't enough money in M-Pesa for this payment. Top up (or use Fuliza), then tap Try again.",
  ],
  [
    /initiator information is invalid|invalid pin|wrong pin|incorrect pin/i,
    "The M-Pesa PIN entered was wrong. Tap Try again and enter the correct PIN.",
  ],
  [
    /ds timeout|cannot be reached|unreachable|no response from user/i,
    "The prompt couldn't reach the phone. Make sure it is on, has network and is not on a call, then tap Try again.",
  ],
  [
    /unable to lock subscriber|already in process|already in progress/i,
    "Another M-Pesa payment is still open on this phone. Wait about a minute, then tap Try again.",
  ],
  [
    /expired|timed? ?out/i,
    "The prompt timed out before the PIN was entered. Tap Try again and enter your PIN within a minute.",
  ],
  [
    /limit/i,
    "This payment is over the M-Pesa limit for this line. Try a smaller order or another M-Pesa number.",
  ],
  [
    /invalid ?phone|phonenumber|msisdn|not registered|invalid (party|account)/i,
    "That number can't receive M-Pesa prompts. Check it is a Safaricom line registered for M-Pesa.",
  ],
  [
    /amount mismatch|different amount/i,
    "M-Pesa reported a different amount from your order total, so we didn't mark it paid. If money left your account, contact us with your order reference.",
  ],
];

export function mpesaFailureAdvice(raw: string | null | undefined): string | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  for (const [pattern, advice] of RULES) {
    if (pattern.test(text)) return advice;
  }
  return null;
}
