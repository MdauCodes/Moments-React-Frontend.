import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { parseRefCode } from "@/lib/whatsappRef";
import { getContactCode, type ContactCodeInfo } from "@/services/orderConfirmApi";

export type ContactVia = "" | "WHATSAPP" | "PHONE" | "WALK_IN" | "OTHER";

interface Props {
  contactVia: ContactVia;
  onContactVia: (v: ContactVia) => void;
  code: string;
  onCode: (v: string) => void;
}

/** How the customer reached us, and the code from their WhatsApp message with where it came from. */
export function OrderSourceFields({ contactVia, onContactVia, code, onCode }: Props) {
  const parsed = parseRefCode(code);
  const [found, setFound] = useState<{ code: string; info: ContactCodeInfo | null } | null>(null);

  useEffect(() => {
    if (!parsed) return;
    let cancelled = false;
    getContactCode(parsed)
      .then((info) => !cancelled && setFound({ code: parsed, info }))
      .catch(() => !cancelled && setFound({ code: parsed, info: null }));
    return () => {
      cancelled = true;
    };
  }, [parsed]);

  const answer = parsed && found?.code === parsed ? found : null;

  return (
    <div className="space-y-2">
      <select
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        value={contactVia}
        onChange={(e) => onContactVia(e.target.value as ContactVia)}
        aria-label="How did the customer contact us?"
      >
        <option value="">How did they contact us?</option>
        <option value="WHATSAPP">WhatsApp</option>
        <option value="PHONE">Phone call</option>
        <option value="WALK_IN">Walk-in</option>
        <option value="OTHER">Other</option>
      </select>
      <Input
        placeholder="WhatsApp code, e.g. (Ref: AB23CD)"
        aria-label="WhatsApp code"
        value={code}
        onChange={(e) => onCode(e.target.value)}
      />
      <p role="status" className="text-xs text-muted-foreground">
        {!code.trim()
          ? "If their message ends with (Ref: …), type that code here."
          : !parsed
            ? "A code is 6 letters and numbers. It will not be saved until it is complete."
            : !answer
              ? "Looking up the code…"
              : !answer.info
                ? "Could not check the code just now. It will still be saved with the order."
                : !answer.info.found
                  ? "Code not found. Check it with the customer's message."
                  : `Source found: ${answer.info.channel ?? "not available"}${answer.info.campaign ? `, campaign ${answer.info.campaign}` : ""}${answer.info.clickedAt ? `, clicked ${new Date(answer.info.clickedAt).toLocaleString("en-KE")}` : ""}`}
      </p>
    </div>
  );
}
