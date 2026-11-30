// "Open a restaurant account" (doc 15 section 25.10 Q4): a restaurant asks Moments for an account.
// The request lands with Moments' sales team, who follow up and open it. Like the rest of the
// portal it is only reachable while RESTAURANT_PORTAL_ENABLED is on (App.tsx).
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { PublicFrame } from "@/components/restaurant/PublicFrame";
import {
  ErrorText,
  Field,
  Muted,
  PortalButton,
  PortalCard,
  inputClass,
  portalColors as c,
} from "@/components/restaurant/portalUi";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { HoneypotField, useBotDefenseFields } from "@/hooks/useBotDefense";
import { restaurantApi } from "@/services/restaurantApi";
import { isEmail } from "@/lib/restaurantPortal";

export default function RestaurantOpenAccountPage() {
  const [businessName, setBusinessName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [area, setArea] = useState("");
  const [note, setNote] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const { honeypot, setHoneypot, toPayload } = useBotDefenseFields();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    document.title = "Open a restaurant account · Moments Packaging";
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!businessName.trim()) return setError("Enter your restaurant's name.");
    if (!contactName.trim())
      return setError("Enter the name of the person Moments should speak to.");
    if (phone.replace(/\D/g, "").length < 9)
      return setError("Enter a phone number Moments can call.");
    if (!isEmail(email)) return setError("Enter a valid email address.");
    if (!area.trim()) return setError("Tell us the area your restaurant is in.");
    setBusy(true);
    try {
      await restaurantApi.requestAccount({
        businessName: businessName.trim(),
        contactName: contactName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        area: area.trim(),
        note: note.trim() || undefined,
        ...toPayload(turnstileToken),
      });
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We couldn't send your request. Please try again in a moment.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicFrame title="Moments Packaging · open a restaurant account">
      {sent ? (
        <PortalCard>
          <h1 className="text-[22px] font-bold">Thank you</h1>
          <Muted className="mt-2">
            We have your request. Someone from Moments will contact you soon to open your restaurant
            account. You'll get an email to confirm it when it's ready.
          </Muted>
          <div className="mt-4">
            <Link className="font-semibold underline" to="/products" style={{ color: c.green }}>
              Back to the shop
            </Link>
          </div>
        </PortalCard>
      ) : (
        <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-3" noValidate>
          <h1 className="text-[22px] font-bold">Open a restaurant account</h1>
          <Muted>
            Tell us about your restaurant and we'll contact you to set up your account, your prices
            and your team.
          </Muted>
          <Field
            label="Restaurant name"
            autoComplete="organization"
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
          />
          <Field
            label="Contact person"
            autoComplete="name"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
          />
          <Field
            label="Phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Field
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field
            label="Area"
            placeholder="e.g. Westlands, Nairobi"
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
          <label className="flex flex-col gap-1 text-[14px] font-semibold">
            Anything we should know (optional)
            <textarea
              className={`${inputClass} min-h-24 py-2`}
              style={{ borderColor: c.line }}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
            />
          </label>
          <HoneypotField value={honeypot} onChange={setHoneypot} />
          <TurnstileWidget onToken={setTurnstileToken} />
          <ErrorText>{error}</ErrorText>
          <PortalButton type="submit" disabled={busy} className="min-h-[52px] text-[16px]">
            {busy ? "Sending…" : "Send my request"}
          </PortalButton>
        </form>
      )}
    </PublicFrame>
  );
}
