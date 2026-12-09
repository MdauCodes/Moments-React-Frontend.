import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import combos640 from "@/assets/christmas/hero-combos-640.webp";
import combos1200 from "@/assets/christmas/hero-combos-1200.webp";
import businesses640 from "@/assets/christmas/hero-businesses-640.webp";
import businesses1200 from "@/assets/christmas/hero-businesses-1200.webp";
import delivery640 from "@/assets/christmas/hero-delivery-640.webp";
import delivery1200 from "@/assets/christmas/hero-delivery-1200.webp";
import gifts640 from "@/assets/christmas/hero-gifts-640.webp";
import gifts1200 from "@/assets/christmas/hero-gifts-1200.webp";

interface Slide {
  kicker: string;
  title: string;
  line: string;
  cta: string;
  to?: string;
  scrollTo?: string;
  small: string;
  large: string;
  wide: boolean;
}

const SLIDES: Slide[] = [
  {
    kicker: "Christmas combos · until 6 Jan",
    title: "Ready-made packaging kits for the festive rush",
    line: "Everything your business needs, in one tap, at a saving.",
    cta: "Shop Christmas combos",
    to: "/combos",
    small: combos640,
    large: combos1200,
    wide: true,
  },
  {
    kicker: "For every business",
    title: "Packaging for the way you work",
    line: "Restaurants, cafes, bakeries, shops, farms and hotels.",
    cta: "Find your kit",
    scrollTo: "for-your-business",
    small: businesses640,
    large: businesses1200,
    wide: true,
  },
  {
    kicker: "Delivery in Nairobi",
    title: "Order today, packed and on its way",
    line: "Order early so it arrives before Christmas.",
    cta: "Start an order",
    to: "/products",
    small: delivery640,
    large: delivery1200,
    wide: false,
  },
  {
    kicker: "Gift and hamper packing",
    title: "Make every gift look special",
    line: "Kraft gift boxes, handled bags, jars and twine.",
    cta: "Shop gift packaging",
    to: "/products?q=gift",
    small: gifts640,
    large: gifts1200,
    wide: false,
  },
];

const pill =
  "mt-5 inline-flex w-fit items-center rounded-full bg-[#e8c878] px-6 py-2.5 text-sm font-semibold text-[#173023] hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export function ChristmasHero() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const reduced = useRef(
    typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    if (paused || reduced.current) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 6000);
    return () => window.clearInterval(id);
  }, [paused, index]);

  const go = (n: number) => setIndex((n + SLIDES.length) % SLIDES.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Christmas offers"
      className="relative overflow-hidden bg-[#173023] text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="mx-auto max-w-[1400px]">
        {SLIDES.map((s, i) => {
          const active = i === index;
          return (
            <div
              key={s.title}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${SLIDES.length}`}
              aria-hidden={!active}
              className={`${active ? "flex" : "hidden"} flex-col md:min-h-[460px] md:flex-row md:items-center md:justify-between`}
            >
              <div className="relative md:order-2 md:h-[460px] md:shrink-0">
                <img
                  src={s.small}
                  srcSet={`${s.small} 640w, ${s.large} 1200w`}
                  sizes={s.wide ? "(min-width: 768px) 720px, 100vw" : "(min-width: 768px) 560px, 100vw"}
                  alt=""
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  className={`aspect-[1/0.8] w-full object-cover object-[70%_40%] [mask-image:linear-gradient(to_bottom,#000_60%,transparent)] md:aspect-auto md:h-full md:object-center md:[mask-image:linear-gradient(to_right,transparent,#000_30%)] ${
                    s.wide ? "md:w-[720px]" : "md:w-[560px]"
                  }`}
                />
              </div>
              <div className="px-5 pb-8 pt-2 md:order-1 md:max-w-md md:px-8 md:py-10 lg:max-w-lg lg:pl-12">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#e8c878]">{s.kicker}</p>
                <h2 className="font-display mt-2 text-3xl font-semibold leading-tight text-white md:text-4xl">
                  {s.title}
                </h2>
                <p className="mt-3 text-sm text-white/85 md:text-base">{s.line}</p>
                {s.to ? (
                  <Link to={s.to} className={pill}>
                    {s.cta}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={pill}
                    onClick={() =>
                      document.getElementById(s.scrollTo!)?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                  >
                    {s.cta}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex justify-center gap-2 pb-4 md:absolute md:bottom-3 md:left-0 md:right-0 md:pb-0">
        {SLIDES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            aria-label={`Show slide ${i + 1} of ${SLIDES.length}`}
            aria-current={i === index}
            onClick={() => go(i)}
            className={`h-2.5 rounded-full transition-all ${i === index ? "w-6 bg-[#e8c878]" : "w-2.5 bg-white/40"}`}
          />
        ))}
      </div>
    </section>
  );
}

/** Soft fade from the hero's green into the page, so there is no hard edge. */
export function ChristmasHeroFade() {
  return (
    <div
      aria-hidden="true"
      className="h-14 md:h-20"
      style={{ background: "linear-gradient(to bottom, #173023, var(--background))" }}
    />
  );
}
