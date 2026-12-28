import { useEffect } from "react";
import { installTapRetry } from "@/lib/contactClick";
import { installContactClicks } from "@/lib/googleConversions";
import { installWhatsAppRefs } from "@/lib/whatsappRef";

/** Mounted once in App.tsx: adds the reference code to WhatsApp links (lib/whatsappRef.ts) and counts
 *  taps on call, email and directions links (lib/googleConversions.ts). */
export function WhatsAppRefCapture() {
  useEffect(() => installWhatsAppRefs(), []);
  useEffect(() => installContactClicks(), []);
  useEffect(() => installTapRetry(), []);
  return null;
}
