// The plain frame for the restaurant pages people reach before they are signed in: confirming an
// account, signing in with a code, and asking for an account. Phone-first, one column.
import type { ReactNode } from "react";

import { portalColors as c } from "./portalUi";

export function PublicFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      className="flex min-h-dvh flex-col"
      style={{
        background: c.page,
        color: c.ink,
        fontFamily: "Inter, 'Segoe UI', Arial, sans-serif",
      }}
    >
      <header style={{ background: "#1D4F5A", color: "#FFFFFF" }}>
        <div className="mx-auto w-full max-w-md px-4 py-3.5 font-bold">{title}</div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-5">
        {children}
      </main>
    </div>
  );
}
