import { sizeLabel } from "@/lib/comboFamilies";
import type { ComboCard } from "@/lib/combos";

/** Small pill tabs to pick a size inside a family card. Renders nothing for a single combo. */
export function FamilySizeSwitch({ members, selectedId, onSelect, className = "" }: { members: ComboCard[]; selectedId: string; onSelect: (c: ComboCard) => void; className?: string }) {
  if (members.length < 2) return null;
  return (
    <div role="tablist" aria-label="Choose a size" data-testid="family-size-switch" className={`flex flex-wrap gap-1 ${className}`}>
      {members.map((m) => {
        const on = m.id === selectedId;
        return (
          <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => onSelect(m)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-[#174d33] bg-[#174d33] text-white" : "border-[#cfe0d5] bg-white text-[#174d33] hover:bg-[#e8f1ea]"}`}>
            {sizeLabel(m)}
          </button>
        );
      })}
    </div>
  );
}
