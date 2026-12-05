import { useEffect, useRef, useState, type ReactNode } from "react";
import { StaffBounceStop, LIVE_STAFF_URL } from "@/components/StaffBounceStop";
import { inStaffMode } from "@/config/staff";
import { allowStaffBounce, clearStaffBounces } from "@/lib/staffBounce";
import { parseCallbackHash, safeLocalNext } from "@/lib/staffLink";
import { shopGate } from "@/lib/testPlatform";
import { TestPlatformBar } from "./TestPlatformBar";
import {
  checkPass,
  clearPass,
  inFrame,
  onTestHost,
  passFromHandoff,
  passFromRedeem,
  readPass,
  shopTestSignInUrl,
  writePass,
} from "./testPassApi";

/** Set when a pass was just handed out here; a refusal of that same pass is not worth another trip. */
export const FRESH_PASS_KEY = "moments.testPassFresh";

function sessionFlag(action: "set" | "take"): boolean {
  try {
    if (action === "set") {
      window.sessionStorage.setItem(FRESH_PASS_KEY, "1");
      return true;
    }
    const had = window.sessionStorage.getItem(FRESH_PASS_KEY) === "1";
    window.sessionStorage.removeItem(FRESH_PASS_KEY);
    return had;
  } catch {
    return false;
  }
}

function Message({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-[60dvh] items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-[6px] border border-[#e6e0d4] bg-white p-5 text-center text-[13px]">
        {children}
      </div>
    </main>
  );
}

/** /auth/test-callback and /auth/test-pass on shop-test: get a pass, store it, go to next. */
function PassLanding({ kind }: { kind: "callback" | "redeem" }) {
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice; a code works once
    started.current = true;
    const { code, next } = parseCallbackHash(window.location.hash);
    window.history.replaceState(null, "", window.location.pathname);
    if (!code) {
      setFailed(true);
      return;
    }
    (kind === "callback" ? passFromHandoff(code) : passFromRedeem(code))
      .then((p) => {
        writePass(p);
        sessionFlag("set");
        window.location.replace(safeLocalNext(next));
      })
      .catch(() => setFailed(true));
  }, [kind]);
  if (!failed) return <Message><p role="status">Opening the test shop…</p></Message>;
  return (
    <Message>
      <p role="alert" className="font-semibold">This test link did not work</p>
      {inFrame() ? (
        <p className="mt-2">Press Reload above to try again.</p>
      ) : (
        <a className="mt-3 inline-block underline" href="https://staff.momentspackaging.com/">
          Go to staff.momentspackaging.com
        </a>
      )}
    </Message>
  );
}

/** The whole shop-test site behind a valid test pass (never a staff session). */
function ShopTestGate({ children }: { children: ReactNode }) {
  const pathname = window.location.pathname;
  const framed = inFrame();
  const [gate] = useState(() =>
    shopGate({ testHost: true, staffMode: false, pathname, pass: readPass(), inFrame: framed }),
  );
  const [checked, setChecked] = useState<"waiting" | "ok" | "error" | "refused" | "fresh-refused" | "stopped">(
    "waiting",
  );

  // To the staff sign-in, unless the bounce guard says sign-in keeps coming back.
  const goToSignIn = () => {
    if (!allowStaffBounce()) return setChecked("stopped");
    window.location.replace(shopTestSignInUrl(`${window.location.pathname}${window.location.search}`));
  };

  useEffect(() => {
    if (gate === "redirect") return goToSignIn();
    if (gate !== "check") return;
    const p = readPass();
    if (!p) return;
    void checkPass(p.pass).then((r) => {
      if (r === "ok") {
        sessionFlag("take");
        clearStaffBounces(); // a pass that works, on a page: the sign-in worked
        return setChecked("ok");
      }
      if (r === "error") return setChecked("error");
      clearPass();
      // The store just handed out this pass and now refuses it: another trip would only loop.
      if (sessionFlag("take")) return setChecked("fresh-refused");
      if (framed) setChecked("refused");
      else goToSignIn();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gate, framed]);

  if (gate === "callback" || gate === "redeem") return <PassLanding kind={gate} />;
  if (checked === "stopped") return <StaffBounceStop onRetry={goToSignIn} />;
  if (checked === "fresh-refused")
    return (
      <Message>
        <p role="alert" className="font-semibold">The test shop refused the pass it just gave you</p>
        <p className="mt-2">Your account may not be allowed on the test shop. Ask an administrator.</p>
        {framed ? (
          <p className="mt-2">Press Reload above to try again.</p>
        ) : (
          <a className="mt-3 inline-block underline" href={LIVE_STAFF_URL}>
            Switch app
          </a>
        )}
      </Message>
    );
  if (gate === "frame-no-pass" || checked === "refused")
    return <Message><p role="alert">No test pass here yet. Press Reload above.</p></Message>;
  if (gate === "redirect") return <Message><p role="status">Taking you to the staff sign-in…</p></Message>;
  if (checked === "waiting") return <Message><p role="status">Checking your test pass…</p></Message>;
  if (checked === "error")
    return (
      <Message>
        <p role="alert">The test store did not answer. Try again in a moment.</p>
        <button type="button" className="mt-3 underline" onClick={() => window.location.reload()}>
          Try again
        </button>
      </Message>
    );
  return <>{children}</>;
}

/**
 * Wraps the shop app. Live hosts and localhost: just the app, nothing added. Test hosts: the "Test platform" bar
 * (hidden inside a frame), and on shop-test the test pass gate. staff-test admin pages keep their own staff
 * sign-in check (AdminProtectedRoute), which sends a signed-out person to the staff site deep link.
 */
export function TestPlatformGate({ children }: { children: ReactNode }) {
  if (!onTestHost()) return <>{children}</>;
  const framed = inFrame();
  return (
    <>
      {!framed && <TestPlatformBar />}
      {inStaffMode() ? children : <ShopTestGate>{children}</ShopTestGate>}
    </>
  );
}
