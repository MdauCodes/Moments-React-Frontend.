import { useEffect, useState } from "react";
import { chuiApi } from "@/services/chuiApi";

let cached: Promise<boolean> | null = null;

/** Whether the locker test page exists here. Asked once; false while unknown or on error. */
export function useChuiTestAvailable(ask: boolean): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!ask) return;
    let cancelled = false;
    cached ??= chuiApi.testPage().then((p) => p.available === true).catch(() => {
      cached = null;
      return false;
    });
    void cached.then((a) => { if (!cancelled) setAvailable(a); });
    return () => { cancelled = true; };
  }, [ask]);
  return available;
}
