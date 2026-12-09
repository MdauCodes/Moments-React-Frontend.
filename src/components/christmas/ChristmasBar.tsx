import { ArrowRight, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import holly from "@/assets/christmas/decor/holly.webp";
import { SLIDES } from "@/components/home/ChristmasHero";
import { useChristmas } from "@/hooks/useChristmas";

export function ChristmasBar() {
  const on = useChristmas();
  const { pathname, search } = useLocation();
  const [open, setOpen] = useState(false);
  const [thumb, setThumb] = useState(0);

  useEffect(() => setOpen(false), [pathname, search]);

  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setThumb((i) => (i + 1) % SLIDES.length), 3500);
    return () => window.clearInterval(id);
  }, [on]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!on) return null;

  return (
    <div className="bg-[#173023] text-white" data-testid="christmas-bar">
      <div className="mx-auto flex h-10 max-w-7xl items-center gap-2.5 px-4 md:h-11 lg:px-8">
        <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-full ring-2 ring-[#e8c878] md:h-8 md:w-8">
          {SLIDES.map((s, i) => (
            <img
              key={s.label}
              src={s.src}
              alt=""
              width={32}
              height={32}
              loading="lazy"
              style={{ objectPosition: "50% 0%" }}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[900ms] ease-in-out ${i === thumb ? "opacity-100" : "opacity-0"}`}
            />
          ))}
        </div>
        <p className="min-w-0 flex-1 truncate text-xs font-semibold text-[#e8c878] md:text-sm">
          Christmas combos, save up to 8%
        </p>
        <img
          src={holly}
          alt=""
          aria-hidden="true"
          width={28}
          height={28}
          loading="lazy"
          className="pointer-events-none h-6 w-6 shrink-0 md:h-7 md:w-7"
        />
        <button
          type="button"
          aria-expanded={open}
          aria-controls="christmas-bar-panel"
          aria-label={open ? "Hide Christmas combos" : "Show Christmas combos"}
          onClick={() => setOpen((o) => !o)}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#e8c878] hover:bg-white/10"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-300 ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>
      <div
        id="christmas-bar-panel"
        aria-hidden={!open}
        className={`grid transition-all duration-300 ease-in-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
      >
        <div className="overflow-hidden">
          <div className="mx-auto max-w-7xl px-4 pb-3 pt-1 lg:px-8">
            <ul className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
              {SLIDES.map((s) => (
                <li
                  key={s.label}
                  className="flex w-40 shrink-0 flex-col gap-2 rounded-xl bg-white/10 p-2"
                >
                  <img
                    src={s.src}
                    alt=""
                    width={160}
                    height={80}
                    loading="lazy"
                    style={{ objectPosition: s.pos }}
                    className="h-20 w-full rounded-lg object-cover"
                  />
                  <p className="truncate text-xs font-semibold">{s.label}</p>
                  <Link
                    to={s.to}
                    tabIndex={open ? 0 : -1}
                    className="inline-flex h-8 items-center justify-center gap-1 rounded-full bg-[#e8c878] px-3 text-xs font-semibold text-[#173023] hover:brightness-105"
                  >
                    <span className="truncate">See combos</span>
                    <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              to="/combos"
              tabIndex={open ? 0 : -1}
              className="text-xs font-semibold text-[#e8c878] underline underline-offset-2"
            >
              See all combos
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
