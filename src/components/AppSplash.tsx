/** Render only while Suspense is actually waiting. The initial shell uses the same festive orb. */
export function AppSplash() {
  return (
    <div className="mpk-loading" role="status" data-mpk-overlay="splash">
      <span className="sr-only">Loading page…</span>
    </div>
  );
}
