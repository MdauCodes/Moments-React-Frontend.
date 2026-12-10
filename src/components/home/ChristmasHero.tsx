import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import combos640 from "@/assets/christmas/hero-combos-640.webp";
import combos1200 from "@/assets/christmas/hero-combos-1200.webp";
import food from "@/assets/christmas/trade-food-560.webp";
import drinks from "@/assets/christmas/trade-drinks-baking-560.webp";
import shops from "@/assets/christmas/trade-shops-farms-560.webp";
import hotels from "@/assets/christmas/trade-hotels-delivery-560.webp";

export interface Slide {
  label: string;
  kicker: string;
  title: string;
  /** Words inside the title drawn in gold with a slow shimmer (owner, 10 Dec). */
  gold?: string;
  /** A second line that fades in after the title. */
  tagline?: string;
  desc: string;
  cta: string;
  to: string;
  src: string;
  srcSet?: string;
  pos: string;
}

const TRADE_DESC = "Ready-made packaging combos for your trade, at a saving.";

export const SLIDES: Slide[] = [
  {
    label: "Christmas",
    kicker: "Christmas combos · until 6 Jan",
    title: "Skip the town run. Your packaging, already packed.",
    gold: "town run.",
    tagline: "Anything Packaging, Tafuta Sisi.",
    desc: "Everything your business needs, in one tap, at a saving.",
    cta: "Shop combos",
    to: "/combos",
    src: combos640,
    srcSet: `${combos640} 640w, ${combos1200} 1200w`,
    pos: "65% 30%",
  },
  {
    label: "Restaurants",
    kicker: "Restaurants and takeaways",
    title: "Deli boxes, burger boxes, foil trays",
    desc: TRADE_DESC,
    cta: "Restaurant combos",
    to: "/combos?kind=restaurant,takeaway,food",
    src: food,
    pos: "50% 22%",
  },
  {
    label: "Cafes & bakeries",
    kicker: "Cafes, juice bars and bakeries",
    title: "Cups, lids, carriers, cake boxes",
    desc: TRADE_DESC,
    cta: "Cafe combos",
    to: "/combos?kind=cafe,coffee,juice,bak",
    src: drinks,
    pos: "50% 22%",
  },
  {
    label: "Shops & farms",
    kicker: "Shops, markets and farms",
    title: "Carrier bags, ziplocks, honey jars",
    desc: TRADE_DESC,
    cta: "Shop combos",
    to: "/combos?kind=shop,supermarket,retail,farm,honey,market",
    src: shops,
    pos: "50% 22%",
  },
  {
    label: "Hotels & gifts",
    kicker: "Hotels, events and gifts",
    title: "Plates, cutlery, parcels, gift bags",
    desc: TRADE_DESC,
    cta: "Hotel combos",
    to: "/combos?kind=hotel,catering,event,gift",
    src: hotels,
    pos: "50% 22%",
  },
];

// Words rise in one by one when the slide shows; the gold words shimmer slowly. Phones that ask
// for less motion get the still text.
const HERO_CSS = `
@keyframes mpk-xh-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes mpk-xh-shine { 0%, 100% { background-position: 100% 0; } 50% { background-position: 0% 0; } }
@keyframes mpk-xh-fade { from { opacity: 0; } to { opacity: 1; } }
.mpk-xh-play .mpk-xh-w { display: inline-block; animation: mpk-xh-rise .55s cubic-bezier(.2,.7,.2,1) both; animation-delay: calc(var(--i) * 80ms); }
.mpk-xh-gold { font-style: italic; color: transparent; -webkit-background-clip: text; background-clip: text; background-size: 250% 100%;
  background-image: linear-gradient(100deg, #c9a24e 0%, #e8c878 35%, #fff3d0 50%, #e8c878 65%, #c9a24e 100%); }
.mpk-xh-play .mpk-xh-gold { animation: mpk-xh-rise .55s cubic-bezier(.2,.7,.2,1) both, mpk-xh-shine 3.4s ease-in-out 1.6s infinite; animation-delay: calc(var(--i) * 80ms), 1.6s; }
.mpk-xh-tag { animation: mpk-xh-fade .8s ease both 1.1s; }
@media (prefers-reduced-motion: reduce) {
  .mpk-xh-play .mpk-xh-w, .mpk-xh-play .mpk-xh-gold, .mpk-xh-tag { animation: none !important; opacity: 1 !important; transform: none !important; }
}`;

function TitleWords({ title, gold }: { title: string; gold?: string }) {
  const at = gold ? title.indexOf(gold) : -1;
  const parts = at < 0 || !gold ? [{ text: title, gold: false }] : [
    { text: title.slice(0, at), gold: false },
    { text: gold, gold: true },
    { text: title.slice(at + gold.length), gold: false },
  ];
  let i = 0;
  return (
    <>
      {parts.flatMap((p, pi) =>
        p.text.split(" ").filter(Boolean).map((w, wi) => (
          <span key={`${pi}-${wi}`}>
            <span className={`mpk-xh-w${p.gold ? " mpk-xh-gold" : ""}`} style={{ ["--i" as string]: i++ }}>
              {w}
            </span>{" "}
          </span>
        )),
      )}
    </>
  );
}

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
      aria-label="Christmas offers and packaging by trade"
      className="bg-[#173023] text-white"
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
      <style>{HERO_CSS}</style>
      <div className="mx-auto max-w-7xl lg:px-8">
        <div className="relative h-[236px] overflow-hidden md:h-[280px]">
          {SLIDES.map((s, i) => {
            const active = i === index;
            return (
              <div
                key={s.label}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${SLIDES.length}`}
                aria-hidden={!active}
                className={`absolute inset-0 overflow-hidden transition-opacity duration-[900ms] ease-in-out ${active ? "opacity-100" : "pointer-events-none opacity-0"}`}
              >
                <img
                  src={s.src}
                  srcSet={s.srcSet}
                  sizes="(min-width: 768px) 46vw, 45vw"
                  alt=""
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : "auto"}
                  style={{
                    objectPosition: s.pos,
                    // Soft left AND bottom edges, so the picture melts into the green with no hard line.
                    maskImage:
                      "linear-gradient(to right, transparent, #000 45%), linear-gradient(to bottom, #000 62%, transparent)",
                    WebkitMaskImage:
                      "linear-gradient(to right, transparent, #000 45%), linear-gradient(to bottom, #000 62%, transparent)",
                    maskComposite: "intersect",
                    WebkitMaskComposite: "source-in",
                  }}
                  className={`absolute inset-y-0 right-0 h-full w-[45%] object-cover md:w-[46%] motion-safe:transition-transform motion-safe:ease-linear ${active ? "motion-safe:scale-[1.06] motion-safe:duration-[7000ms]" : "scale-100 motion-safe:duration-[900ms]"}`}
                />
                <div className="relative z-10 flex h-full w-[58%] flex-col justify-center px-4 md:w-[54%] md:px-0">
                  <p className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-wide text-[#e8c878] md:text-xs md:tracking-widest">
                    {s.kicker}
                  </p>
                  <h2
                    className={`font-display mt-1 text-[19px] [text-wrap:balance] font-semibold leading-tight text-white md:text-[32px] ${s.tagline ? "line-clamp-3" : "line-clamp-2"} ${active ? "mpk-xh-play" : ""}`}
                  >
                    <TitleWords title={s.title} gold={s.gold} />
                  </h2>
                  {s.tagline ? (
                    <p
                      key={active ? "on" : "off"}
                      className="font-display mpk-xh-tag mt-1 whitespace-nowrap text-[12px] italic text-[#e8c878] md:mt-2 md:text-lg"
                    >
                      {s.tagline}
                    </p>
                  ) : (
                    <p className="mt-2 hidden text-base text-white/80 md:block">{s.desc}</p>
                  )}
                  <div className="mt-3 flex flex-col items-start gap-2 md:mt-4 md:flex-row md:items-center md:gap-5">
                    <Link
                      to={s.to}
                      tabIndex={active ? 0 : -1}
                      className="inline-flex h-10 w-fit items-center gap-2 whitespace-nowrap rounded-full bg-[#e8c878] px-6 text-sm font-semibold tracking-wide text-[#173023] shadow-sm hover:brightness-105 md:h-12 md:px-8 md:text-base"
                    >
                      {s.cta}
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </Link>
                    {/* The everyday catalogue stays one tap away, but quieter than the combo button. */}
                    <Link
                      to="/products"
                      tabIndex={active ? 0 : -1}
                      className="text-xs font-medium text-white/80 underline decoration-white/40 underline-offset-4 hover:text-white md:text-sm"
                    >
                      or browse all packaging
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex gap-4 overflow-x-auto px-4 pb-2 pt-1 md:gap-8 md:px-0 md:pb-4 md:pt-2 [scrollbar-width:none]">
          {SLIDES.map((s, i) => (
            <button
              key={s.label}
              type="button"
              aria-label={`Show ${s.label} offer`}
              aria-current={i === index}
              onClick={() => go(i)}
              className={`flex h-[44px] shrink-0 items-center gap-2 whitespace-nowrap text-xs md:h-[92px] md:gap-3 md:text-base ${
                i === index ? "font-semibold text-white" : "text-white/70"
              }`}
            >
              <img
                src={s.src}
                alt=""
                loading="lazy"
                style={{ objectPosition: "50% 0%" }}
                className={`h-8 w-8 rounded-full object-cover md:h-20 md:w-20 ${i === index ? "ring-2 ring-[#e8c878] md:ring-[3px]" : ""}`}
              />
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Soft fade from the band's green into the page, so there is no hard edge. */
export function ChristmasHeroFade() {
  return (
    <div
      aria-hidden="true"
      className="h-7 md:h-10"
      style={{ background: "linear-gradient(to bottom, #173023, var(--background))" }}
    />
  );
}
