import { clearStaffBounces } from "@/lib/staffBounce";

export const LIVE_STAFF_URL = "https://staff.momentspackaging.com/";

/** Shown on a test host when the trips to the live staff sign-in keep coming back (see staffBounce). */
export function StaffBounceStop({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="flex min-h-[60dvh] items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-[6px] border border-[#e6e0d4] bg-white p-5 text-center text-[13px]">
        <p role="alert" className="font-semibold">
          Sign-in to the test platform keeps failing
        </p>
        <p className="mt-2">
          We stopped sending you back to the staff site. Try again, or switch app and ask an administrator.
        </p>
        <button
          type="button"
          className="mt-3 underline"
          onClick={() => {
            clearStaffBounces();
            onRetry();
          }}
        >
          Try again
        </button>
        <a className="mt-3 block underline" href={LIVE_STAFF_URL}>
          Switch app
        </a>
      </div>
    </main>
  );
}
