import { CalendarClock } from "lucide-react";
import { useHolidayClosure } from "@/hooks/useHolidayClosure";

/** When the team is away and when orders are prepared. `box` is for beside the Pay button. */
export function HolidayNotice({ box = false }: { box?: boolean }) {
  const { message } = useHolidayClosure();
  if (!message) return null;
  return (
    <div
      role="note"
      data-testid="holiday-notice"
      className={
        box
          ? "rounded-2xl border border-[#e8c878] bg-[#fdf6e3] p-4 text-[#3a2a08]"
          : "bg-[#fdf6e3] px-4 py-2.5 text-[#3a2a08] lg:px-8"
      }
    >
      <div className={`flex items-start gap-2.5 text-sm ${box ? "" : "mx-auto max-w-7xl"}`}>
        <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{message}</p>
      </div>
    </div>
  );
}
