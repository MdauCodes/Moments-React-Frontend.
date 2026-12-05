import { useEffect, useRef, useState } from "react";
import { normalizeAdminSession, writeAdminSession } from "@/services/adminApi";
import { STAFF_LINK_USED_KEY, parseCallbackHash, safeLocalNext } from "@/lib/staffLink";
import { redeemTestHandoff, writeSession } from "./staffApi";

const LIVE_STAFF_URL = "https://staff.momentspackaging.com/";

/**
 * /auth/test-callback#code=...&next=/admin on the test staff site: swaps the staff site's code for a session
 * on the test store, stores it as the normal staff sign-in does, then goes to `next` (paths on this site only).
 */
export default function TestCallback() {
  // "link": the code was missing or refused; "no-admin": the code worked but the test shop gave no admin session.
  const [failed, setFailed] = useState<false | "link" | "no-admin">(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice; a code works once
    started.current = true;
    const { code, next } = parseCallbackHash(window.location.hash);
    window.history.replaceState(null, "", window.location.pathname);
    if (!code) {
      setFailed("link");
      return;
    }
    redeemTestHandoff(code)
      .then(({ session, raw }) => {
        writeSession(session);
        // The admin pages read their own session record: sign them in from the same answer.
        // If that fails, stay here: going on to /admin would send the browser back to the live staff site,
        // which is already signed in and hands over again, forever.
        try {
          writeAdminSession(
            normalizeAdminSession({
              ...(session.staff ?? {}),
              ...raw,
            } as Parameters<typeof normalizeAdminSession>[0]),
          );
          window.localStorage.setItem(STAFF_LINK_USED_KEY, "1");
        } catch {
          setFailed("no-admin");
          return;
        }
        window.location.replace(safeLocalNext(next));
      })
      .catch(() => setFailed("link"));
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#faf7f0] px-4 font-sans text-[#17241c]">
      <div className="w-full max-w-sm rounded-[6px] border border-[#e6e0d4] bg-white p-5 text-center sm:p-6">
        {failed ? (
          <>
            <h1 role="alert" className="text-[17px] font-semibold">
              {failed === "no-admin" ? "No admin role on the test shop" : "This test sign-in link did not work"}
            </h1>
            <p className="mt-2 text-[13px] text-[#56615a]">
              {failed === "no-admin"
                ? "Your account can open the test platform but has no admin role on the test shop. Ask an administrator."
                : "It may have expired. Start again from the staff site."}
            </p>
            <a
              href={LIVE_STAFF_URL}
              className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-[4px] bg-[#1f6b45] px-4 text-[13px] font-medium text-white"
            >
              Switch app
            </a>
          </>
        ) : (
          <p role="status" className="text-[13px] text-[#56615a]">
            Signing you in to the test platform…
          </p>
        )}
      </div>
    </main>
  );
}
