// Signing in to the restaurant portal (doc 15 section 25.2): email, then the 6-digit code emailed to
// that address. No passwords. The code lasts 10 minutes; a new one can be asked for after 60 seconds.
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { PublicFrame } from "@/components/restaurant/PublicFrame";
import {
  ErrorText,
  Field,
  Muted,
  PortalButton,
  inputClass,
  portalColors as c,
} from "@/components/restaurant/portalUi";
import { useAuth } from "@/contexts/AuthContext";
import { handleStaffUser, handleUseStaffLinkError } from "@/lib/staffSignIn";
import { restaurantApi, RestaurantApiError } from "@/services/restaurantApi";
import {
  cleanCode,
  isEmail,
  resendWait,
  safeNext,
  signInCodeMessage,
} from "@/lib/restaurantPortal";

export default function RestaurantSignInPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { setSession, logout, isAuthenticated, authChecked } = useAuth();
  const next = safeNext(params.get("next"));

  const [email, setEmail] = useState(params.get("email") ?? "");
  const [code, setCode] = useState("");
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Sign in · Moments Packaging restaurants";
  }, []);

  // Already signed in: straight on.
  useEffect(() => {
    if (authChecked && isAuthenticated) navigate(next, { replace: true });
  }, [authChecked, isAuthenticated, navigate, next]);

  // Ticks only while the resend countdown runs.
  const wait = resendWait(sentAt, now);
  useEffect(() => {
    if (sentAt == null || wait <= 0) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [sentAt, wait]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!isEmail(email))
      return setError("Enter the email address your restaurant uses with Moments.");
    setBusy(true);
    try {
      await restaurantApi.requestCode(email.trim());
      setCode("");
      setSentAt(Date.now());
      setNow(Date.now());
    } catch (err) {
      if (await handleUseStaffLinkError(err, logout)) return;
      setError(
        err instanceof RestaurantApiError
          ? signInCodeMessage(err.status, err.message)
          : "We couldn't send a code. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const digits = cleanCode(code);
    if (!digits) return setError("Enter the 6-digit code from the email.");
    setBusy(true);
    try {
      const result = await restaurantApi.verifyCode(email.trim(), digits);
      // Shop rule: a staff email is sent to the staff sign-in, not let in as a restaurant member.
      if (await handleStaffUser(result.user, logout)) return;
      setSession(result.user);
      navigate(next, { replace: true });
    } catch (err) {
      setError(
        err instanceof RestaurantApiError
          ? signInCodeMessage(err.status, err.message)
          : "We couldn't check that code. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const codeStep = sentAt != null;

  return (
    <PublicFrame title="Moments Packaging · restaurant sign-in">
      {!codeStep ? (
        <form onSubmit={(e) => void sendCode(e)} className="flex flex-col gap-3" noValidate>
          <h1 className="text-[22px] font-bold">Sign in</h1>
          <Muted>
            Enter your email and we'll send you a 6-digit code. There is no password to remember.
          </Muted>
          <Field
            label="Your email"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
          <ErrorText>{error}</ErrorText>
          <PortalButton type="submit" disabled={busy} className="min-h-[52px] text-[16px]">
            {busy ? "Sending…" : "Send me a code"}
          </PortalButton>
        </form>
      ) : (
        <form onSubmit={(e) => void verify(e)} className="flex flex-col gap-3" noValidate>
          <h1 className="text-[22px] font-bold">Enter your code</h1>
          <Muted>
            We sent a code to <strong>{email.trim()}</strong>. It works for 10 minutes. If you don't
            see it, check your spam folder.
          </Muted>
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
              autoFocus
            />
          </label>
          <ErrorText>{error}</ErrorText>
          <PortalButton type="submit" disabled={busy} className="min-h-[52px] text-[16px]">
            {busy ? "Checking…" : "Sign in"}
          </PortalButton>
          <PortalButton
            variant="secondary"
            disabled={busy || wait > 0}
            onClick={() => void sendCode()}
          >
            {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </PortalButton>
          <button
            type="button"
            className="min-h-11 text-[14px] font-semibold underline"
            style={{ color: c.muted }}
            onClick={() => {
              setSentAt(null);
              setError(null);
            }}
          >
            Use a different email
          </button>
        </form>
      )}
      <Muted>
        Not a restaurant account yet?{" "}
        <Link className="font-semibold underline" to="/restaurant/open-account">
          Ask Moments to open one
        </Link>
        .
      </Muted>
    </PublicFrame>
  );
}
