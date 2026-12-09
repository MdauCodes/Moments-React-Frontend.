import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { COMBO_STEPS, stepLabelMode, type StepLabelMode } from "@/lib/combos";

interface Props {
  current: number;
  /** Steps after this one cannot be opened yet (a new combo with a required field missing). */
  reachable: number;
  /** Tabs (an existing combo) or numbered steps (a new one). */
  mode: "steps" | "tabs";
  onGo: (i: number) => void;
  /** Steps that are complete get a tick. Left out: the steps before the current one. */
  done?: readonly boolean[];
}

/** The bar across the top of the combo screen. It always fits its width: names shorten, then only numbers show. */
export function ComboStepBar({ current, reachable, mode, onGo, done }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [labels, setLabels] = useState<StepLabelMode>("full");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setLabels(stepLabelMode(el.clientWidth, COMBO_STEPS.length));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Tabs: the arrow keys, Home and End move between sections (the usual keys for a tab list).
  function onKeyDown(e: KeyboardEvent<HTMLOListElement>) {
    if (mode !== "tabs") return;
    const last = Math.min(reachable, COMBO_STEPS.length - 1);
    const to = e.key === "ArrowRight" ? (current + 1 > last ? 0 : current + 1)
      : e.key === "ArrowLeft" ? (current - 1 < 0 ? last : current - 1)
      : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (to == null) return;
    e.preventDefault();
    onGo(to);
    e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")[to]?.focus();
  }
  return (
    <nav ref={ref} aria-label={mode === "tabs" ? "Combo sections" : "Combo steps"} className="combo-stepbar" data-labels={labels}>
      <ol role={mode === "tabs" ? "tablist" : undefined} onKeyDown={onKeyDown} style={{ display: "flex", gap: 4, margin: 0, padding: 0, listStyle: "none", overflow: "hidden" }}>
        {COMBO_STEPS.map((s, i) => {
          const isDone = (done ? !!done[i] : mode === "steps" && i < current) && i !== current;
          const active = i === current;
          const locked = i > reachable;
          const text = labels === "full" ? s.label : labels === "short" ? s.short : null;
          return (
            <li key={s.id} role={mode === "tabs" ? "presentation" : undefined} style={{ flex: "1 1 0", minWidth: 0 }}>
              <button
                type="button"
                role={mode === "tabs" ? "tab" : undefined}
                aria-selected={mode === "tabs" ? active : undefined}
                tabIndex={mode === "tabs" && !active ? -1 : undefined}
                aria-current={mode === "steps" && active ? "step" : undefined}
                aria-label={`${i + 1}. ${s.label}${isDone ? ", done" : ""}`}
                disabled={locked}
                onClick={() => onGo(i)}
                title={locked ? "Finish the earlier steps first" : s.label}
                style={{
                  width: "100%", display: "flex", alignItems: "center", justifyContent: text ? "flex-start" : "center", gap: 7,
                  padding: text ? "7px 9px" : "7px 4px", borderRadius: 10, border: 0, minWidth: 0,
                  cursor: locked ? "not-allowed" : "pointer", textAlign: "left", font: "inherit", fontSize: 12.5, fontWeight: 600,
                  background: active ? "var(--cream)" : "transparent",
                  color: active ? "var(--forest)" : locked ? "color-mix(in oklab, var(--cream) 45%, transparent)" : "var(--cream)",
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    flex: "0 0 auto", width: 22, height: 22, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center",
                    fontSize: 11, fontWeight: 800,
                    background: active ? "var(--forest)" : isDone ? "var(--clay)" : "color-mix(in oklab, var(--cream) 18%, transparent)",
                    color: active ? "var(--cream)" : isDone ? "white" : "inherit",
                  }}
                >
                  {isDone ? "✓" : i + 1}
                </span>
                {text && <span aria-hidden="true" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{text}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
