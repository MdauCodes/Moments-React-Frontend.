import { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import { useAccessibility } from "@/contexts/AccessibilityContext";
import { greetingWindow } from "@/lib/yearEnd";
import portraits from "@/assets/christmas/year-end-2026.webp";
import "./YearEndGreeting.css";

const slides = [
  ["How was your 2026?", "A toast from Moments"],
  ["Ours was better", "because you were in it."],
  ["Staff & management", "Thank you for the care in every box."],
  ["Suppliers, riders & partners", "You got it there, even in Nairobi traffic."],
  ["To our customers", "Thank you for trusting us."],
  ["Asante sana for 2026!", "Happy 2027 from all of us at Moments."],
];
const last = slides.length - 1;
// Keep client-side navigation quiet. A new document always gets the opening again.
let completedInDocument = false;
const key = "moments:2026-toast";
const motion = "(prefers-reduced-motion: reduce)";

function readStatus() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function dismiss() {
  try {
    sessionStorage.setItem(key, "dismissed");
  } catch {
    // Private browsing can disable storage. The controls still work on this page.
  }
}

/** Keep long-lived shop tabs in sync across both Nairobi midnights. */
export function useYearEnd() {
  const [active, setActive] = useState(() => greetingWindow(Date.now()).active);
  useEffect(() => {
    let timer: number | undefined;
    function check() {
      clearTimeout(timer);
      const now = Date.now();
      const { active, next } = greetingWindow(now);
      setActive(active);
      if (next) timer = window.setTimeout(check, Math.min(next - now, 2_147_483_647));
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return active;
}

export function YearEndGreeting() {
  const { prefs } = useAccessibility();
  const [dismissed, setDismissed] = useState(() => readStatus() === "dismissed");
  const [reduced, setReduced] = useState(() => window.matchMedia?.(motion).matches ?? false);
  const staticView = reduced || prefs.reduceMotion;
  const [index, setIndex] = useState(() => (completedInDocument ? last : 0));
  const [ready, setReady] = useState(() => !document.querySelector("#mpk-orb[data-opening]"));
  const [paused, setPaused] = useState(false);
  const current = staticView ? last : index;
  const done = current === last;

  useEffect(() => {
    const media = window.matchMedia?.(motion);
    if (!media) return;
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (ready) return;
    const start = () => setReady(true);
    window.addEventListener("mpk:opening-done", start);
    if (!document.querySelector("#mpk-orb[data-opening]")) start();
    return () => window.removeEventListener("mpk:opening-done", start);
  }, [ready]);

  useEffect(() => {
    if (!ready || dismissed || paused || staticView) return;
    if (done) {
      completedInDocument = true;
      return;
    }
    const id = window.setTimeout(() => setIndex(index + 1), index < 2 ? 2300 : 3200);
    return () => window.clearTimeout(id);
  }, [index, dismissed, paused, staticView, done, ready]);

  if (dismissed) return null;
  const Control = done ? RotateCcw : paused ? Play : Pause;
  return (
    <div className="year-toast" role="region" aria-label="New Year greeting">
      <div className="year-toast__inner">
        <span className="sr-only">
          How was your 2026? Ours was better because you were in it. Thank you to our customers,
          staff, management, suppliers, riders and partners. Happy 2027 from Moments Packaging!
        </span>
        <div className="year-toast__scene" aria-hidden="true">
          <span key={current} className="year-toast__portrait">
            <img
              src={portraits}
              alt=""
              width="816"
              height="136"
              fetchPriority="high"
              style={{ transform: `translateX(-${(current * 100) / slides.length}%)` }}
            />
          </span>
          {/* Sharing one grid cell reserves the tallest message at any text size. */}
          <div className="year-toast__messages">
            {slides.map(([title, line], i) => (
              <span key={title} className="year-toast__copy" data-active={i === current}>
                <strong>{title}</strong>
                <span>{line}</span>
              </span>
            ))}
          </div>
        </div>
        {!staticView && (
          <button
            type="button"
            aria-label={done ? "Replay greeting" : paused ? "Resume greeting" : "Pause greeting"}
            onClick={() => (done ? setIndex(0) : setPaused(!paused))}
          >
            <Control size={16} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss greeting"
          onClick={() => {
            dismiss();
            setDismissed(true);
          }}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
