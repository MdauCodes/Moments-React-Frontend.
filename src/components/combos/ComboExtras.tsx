import { MessageCircle, Truck } from "lucide-react";
import { whatsappLink } from "@/data/products";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import type { ComboFaq } from "@/lib/combos";

export const FREE_DELIVERY_FROM = 5000;
export const SITE_ORIGIN = "https://momentspackaging.com";

/** True when the combo price is high enough for free delivery in Nairobi CBD. */
export function freeDeliveryApplies(price: number | null | undefined): boolean {
  return typeof price === "number" && Number.isFinite(price) && price >= FREE_DELIVERY_FROM;
}

/** The WhatsApp link for asking about one combo (the shop's own number and link helper). */
export function comboWhatsappHref(name: string, slug: string): string {
  return whatsappLink(`Hi Moments, I'm interested in the ${name} combo: ${SITE_ORIGIN}/combos/${slug}`);
}

export function ComboWhatsAppButton({ name, slug }: { name: string; slug: string }) {
  return (
    <a href={comboWhatsappHref(name, slug)} target="_blank" rel="noopener noreferrer" data-testid="combo-whatsapp"
      className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border-2 border-forest/30 bg-white px-5 py-2.5 text-center text-sm font-semibold text-forest hover:bg-secondary">
      <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Ask about this combo on WhatsApp</span>
    </a>
  );
}

export function FreeDeliveryNote({ price }: { price: number | null | undefined }) {
  if (!freeDeliveryApplies(price)) return null;
  return (
    <p className="mt-3 flex items-center gap-2 rounded-xl bg-[#e8c878]/25 px-3 py-2 text-sm font-semibold text-forest" data-testid="free-delivery">
      <Truck className="h-4 w-4 shrink-0" aria-hidden="true" />Free delivery in Nairobi CBD
    </p>
  );
}

/** "Who it's for" and the FAQ, each only when the store sent it. */
export function ComboKindExtras({ whoFor, faqs }: { whoFor?: string | null; faqs?: ComboFaq[] | null }) {
  const who = whoFor?.trim();
  const list = (faqs ?? []).filter((f) => f.question?.trim() && f.answer?.trim());
  if (!who && list.length === 0) return null;
  return (
    <section className="mx-auto max-w-3xl px-5 pb-10 lg:px-8" data-testid="combo-kind-extras">
      {who && (
        <div data-testid="combo-who-for">
          <h2 className="font-display text-xl text-forest">Who it's for</h2>
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-foreground/80">{who}</p>
        </div>
      )}
      {list.length > 0 && (
        <div className={who ? "mt-8" : ""} data-testid="combo-faq">
          <h2 className="font-display text-xl text-forest">Questions people ask</h2>
          <Accordion type="single" collapsible className="mt-2 rounded-2xl border border-border bg-card px-4">
            {list.map((f, i) => (
              <AccordionItem key={`${i}-${f.question}`} value={`faq-${i}`} className={i === list.length - 1 ? "border-b-0" : ""}>
                <AccordionTrigger className="gap-3 text-base">{f.question}</AccordionTrigger>
                <AccordionContent className="whitespace-pre-line text-sm text-foreground/80">{f.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      )}
    </section>
  );
}
