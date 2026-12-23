import { useEffect, useState } from "react";
import { currentClosure, holidayMessage } from "@/lib/holidayClosure";

/** Checked every minute, so a page left open changes by itself when a closure starts or ends. */
export function useHolidayClosure() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return { message: holidayMessage(now), away: currentClosure(now) };
}
