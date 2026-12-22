import { useEffect } from "react";
import { installWhatsAppRefs } from "@/lib/whatsappRef";

/** Mounted once in App.tsx: adds the reference code to WhatsApp links (see lib/whatsappRef.ts). */
export function WhatsAppRefCapture() {
  useEffect(() => installWhatsAppRefs(), []);
  return null;
}
