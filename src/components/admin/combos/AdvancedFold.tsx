import { useId, useState, type ReactNode } from "react";

/** Fine controls kept out of the way: closed until the button is pressed. */
export function AdvancedFold({ children, label = "advanced options", defaultOpen = false }: { children: ReactNode; label?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div>
      <button type="button" className="admin-btn admin-btn-ghost" style={{ padding: "4px 10px", fontSize: 12, minHeight: 0 }}
        aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? "Hide" : "Show"} {label}
      </button>
      {open && <div id={id} style={{ marginTop: 10, display: "grid", gap: 12 }}>{children}</div>}
    </div>
  );
}
