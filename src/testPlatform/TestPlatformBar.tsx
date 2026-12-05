import { STAFF_ADDRESSES } from "@/config/staff";

/** Slim bar on every test page: "Test platform", the made-up-data note and "Switch app" (the staff chooser). */
export function TestPlatformBar() {
  return (
    <div
      role="region"
      aria-label="Test platform"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-yellow-300 bg-yellow-50 px-3 py-1.5 text-[12.5px] text-yellow-900"
    >
      <strong className="font-semibold">Test platform</strong>
      <span>Made-up data, nothing here touches real customers</span>
      <a
        href={`${STAFF_ADDRESSES.staffUrl.replace(/\/+$/, "")}/`}
        className="ml-auto rounded-[4px] border border-yellow-400 bg-white px-2 py-0.5 font-medium text-yellow-900 hover:bg-yellow-100"
      >
        Switch app
      </a>
    </div>
  );
}
