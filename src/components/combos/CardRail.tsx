import { useRef, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** One row of cards that scrolls sideways: swipe on phones, arrow buttons on wider screens. */
export function CardRail({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  const ref = useRef<HTMLUListElement>(null);
  const move = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" });
  };
  const arrow = "hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#cfe0d5] bg-white shadow-sm hover:bg-[#e8f1ea] sm:flex";
  return (
    <div className="relative mt-5 flex items-center gap-2">
      <button type="button" onClick={() => move(-1)} aria-label={`Show previous ${label}`} className={arrow}><ChevronLeft className="h-5 w-5" aria-hidden="true" /></button>
      <ul ref={ref} aria-label={label} data-testid={testId} className="relative -mx-5 flex min-w-0 flex-1 snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto scroll-smooth px-5 pb-2 sm:mx-0 sm:scroll-px-0 sm:gap-5 sm:px-0">
        {children}
      </ul>
      <button type="button" onClick={() => move(1)} aria-label={`Show next ${label}`} className={arrow}><ChevronRight className="h-5 w-5" aria-hidden="true" /></button>
    </div>
  );
}

const RAIL_WIDE = "shrink-0 snap-start sm:w-[calc((100%-1.25rem)/2)] sm:max-w-none md:w-[calc((100%-2.5rem)/3)] lg:w-[calc((100%-3.75rem)/4)]";
/** Width of one combo card in a CardRail: most of a phone screen, then 2, 3 or 4 across. */
export const RAIL_ITEM = `flex w-[72vw] max-w-[300px] ${RAIL_WIDE}`;
/** Width of one product card in a CardRail: a little narrower on phones, then 2, 3 or 4 across. */
export const RAIL_ITEM_PRODUCT = `flex w-[62vw] max-w-[240px] ${RAIL_WIDE}`;
