// Confirming a place in a restaurant (doc 15 section 25.2). The email links here as
// /restaurant/join?email=...&code=...: one tap on "Confirm my account" confirms and signs the person
// in. No password anywhere. Names are asked only when the store says it needs them. Without the
// code in the link, the person types the 6-digit code from the email.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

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
import { useAuth } from "@/contexts/AuthContext";
import { handleStaffUser, handleUseStaffLinkError } from "@/lib/staffSignIn";
import { restaurantApi } from "@/services/restaurantApi";
import { cleanCode, isEmail, joinNeedsNames } from "@/lib/restaurantPortal";

export default function RestaurantJoinPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSession, logout } = useAuth();

  const linkCode = cleanCode(params.get("code") ?? "");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [code, setCode] = useState(linkCode ?? "");
  const [needNames, setNeedNames] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Confirm your account · Moments Packaging";
  }, []);

  const oneTap = !!linkCode && isEmail(email);

  async function confirm(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    const digits = cleanCode(code);
    if (!isEmail(email)) return setError("Enter the email address Moments wrote to.");
    if (!digits) return setError("Enter the 6-digit code from the email.");
    if (needNames && (!firstName.trim() || !lastName.trim())) {
      return setError("Enter your first and last name.");
    }
    setBusy(true);
    try {
      const result = await restaurantApi.acceptInvite({
        email: email.trim(),
        code: digits,
        ...(needNames ? { firstName: firstName.trim(), lastName: lastName.trim() } : {}),
      });
      // Shop rule: a staff email is sent to the staff sign-in, not let in as a restaurant member.
      if (await handleStaffUser(result.user, logout)) return;
      setSession(result.user);
      navigate(result.role === "OWNER" ? "/restaurant/setup" : "/restaurant", { replace: true });
    } catch (err) {
      if (await handleUseStaffLinkError(err, logout)) return;
      const message = err instanceof Error ? err.message : "That code didn't work.";
      if (joinNeedsNames(message)) {
        setNeedNames(true);
        setError(null);
      } else {
        setError(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicFrame title="Moments Packaging · your restaurant account">
      {needNames ? (
        <form onSubmit={(e) => void confirm(e)} className="flex flex-col gap-3" noValidate>
          <h1 className="text-[22px] font-bold">What is your name?</h1>
          <Muted>
            So your team and Moments know who you are. You'll sign in with{" "}
            <strong>{email.trim()}</strong> and a code we email you, never a password.
          </Muted>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="First name"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              autoFocus
            />
            <Field
              label="Last name"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
          <ErrorText>{error}</ErrorText>
          <PortalButton type="submit" disabled={busy} className="min-h-[52px] text-[16px]">
            {busy ? "Confirming…" : "Confirm my account"}
          </PortalButton>
        </form>
      ) : oneTap ? (
        <PortalCard>
          <h1 className="text-[22px] font-bold">Confirm your account</h1>
          <Muted className="mt-2">
            Moments Packaging has added <strong>{email.trim()}</strong> to a restaurant account. One
            tap and you are in. There is no password to make.
          </Muted>
          <div className="mt-3">
            <ErrorText>{error}</ErrorText>
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <PortalButton
              onClick={() => void confirm()}
              disabled={busy}
              className="min-h-[52px] text-[16px]"
            >
              {busy ? "Confirming…" : "Confirm my account"}
            </PortalButton>
          </div>
          {error && (
            <Muted className="mt-3">
              The link works once, for 7 days. If it has run out, ask your restaurant's owner or
              Moments for a new one, or{" "}
              <Link className="font-semibold underline" to="/restaurant/sign-in">
                sign in with a code
              </Link>{" "}
              if you have confirmed before.
            </Muted>
          )}
        </PortalCard>
      ) : (
        <form onSubmit={(e) => void confirm(e)} className="flex flex-col gap-3" noValidate>
          <h1 className="text-[22px] font-bold">Enter the code from the email</h1>
          <Field
            label="Email Moments wrote to"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <label className="flex flex-col gap-1 text-[14px] font-semibold">
            6-digit code
            <input
              className={`${inputClass} text-center text-[24px] font-bold tracking-[0.3em]`}
              style={{ borderColor: c.line }}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
            />
          </label>
          <ErrorText>{error}</ErrorText>
          <PortalButton type="submit" disabled={busy} className="min-h-[52px] text-[16px]">
            {busy ? "Checking…" : "Confirm my account"}
          </PortalButton>
        </form>
      )}
    </PublicFrame>
  );
}
