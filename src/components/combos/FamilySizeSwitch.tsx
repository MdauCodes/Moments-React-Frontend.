import { sizeLabel } from "@/lib/comboFamilies";
import type { ComboCard } from "@/lib/combos";

/** Small pill tabs to pick a size inside a family card. Renders nothing for a single combo. */
export function FamilySizeSwitch({ members, selectedId, onSelect, className = "" }: { members: ComboCard[]; selectedId: string; onSelect: (c: ComboCard) => void; className?: string }) {
  if (members.length < 2) return null;
  return (
    <div role="tablist" aria-label="Choose a size" data-testid="family-size-switch" className={`flex w-full gap-1 rounded-full border border-[#d8e4db] bg-[#f4f8f5] p-1 ${className}`}>
      {members.map((m) => {
        const on = m.id === selectedId;
        return (
          <button key={m.id} type="button" role="tab" aria-selected={on} onClick={() => onSelect(m)}
            className={`min-h-[32px] min-w-0 flex-1 truncate rounded-full px-2 text-xs font-semibold transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-1 ${on ? "bg-[#174d33] text-white shadow-sm" : "text-[#174d33] hover:bg-[#e8f1ea]"}`}>
            {sizeLabel(m)}
          </button>
        );
      })}
    </div>
  );
}
