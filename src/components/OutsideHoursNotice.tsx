import { Clock } from "lucide-react";
import { cleanOutsideHoursMessage } from "@/lib/outsideHours";

/** Calm info box for the server-written "we're closed" sentence. Renders nothing when null. */
export function OutsideHoursNotice({
  message,
  className = "",
}: {
  message: string | null | undefined;
  className?: string;
}) {
  const text = cleanOutsideHoursMessage(message);
  if (!text) return null;
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-4 text-left text-sm text-foreground ${className}`}
    >
      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
