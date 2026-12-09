import { isNewCombo } from "@/lib/combos";

/** Small "New" pill for a recently added combo. Shows nothing when the card has no newSince date. */
export function NewPill({ since, className = "" }: { since?: string | null; className?: string }) {
  if (!isNewCombo(since)) return null;
  return <span data-testid="combo-new-pill" className={`inline-block rounded-full bg-[#f2c94c] px-2.5 py-0.5 text-xs font-bold text-[#3a2c00] ${className}`}>New</span>;
}
