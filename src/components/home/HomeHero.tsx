import { Link } from "react-router-dom";
import { useEnquiry } from "@/contexts/EnquiryContext";
import { imageForSegment } from "@/lib/segmentImages";
import { responsiveSegmentImage } from "@/lib/segmentImagesSmall";

/** The same dark green the home page header uses, so the header and the hero read as one block. */
export const HOME_GREEN = "color-mix(in oklab, var(--forest) 94%, black)";

const PHOTO = responsiveSegmentImage(imageForSegment("food packaging", 0));

// Two masks on two boxes (not mask-composite, which browsers spell differently): the wrapper melts the
// photo's left edge into the green, the picture itself melts its bottom edge.
const FADE_LEFT = "linear-gradient(to right, transparent, rgba(0,0,0,.45) 40%, #000)";
const FADE_BOTTOM = "linear-gradient(to bottom, #000 50%, transparent)";

const SECONDARY =
  "inline-flex min-h-[44px] items-center justify-center rounded-full border-[1.5px] border-[#e8c878] bg-[#2b4c3a] px-3 text-center text-sm font-semibold text-white hover:brightness-110 md:min-h-[48px] md:px-8";

/** The top of the home page: one solid colour, one line about the shop, three ways in. */
export function HomeHero() {
  const { openEnquiry } = useEnquiry();
  return (
    <section aria-labelledby="home-hero-title" data-testid="home-hero" className="relative overflow-hidden text-white" style={{ background: HOME_GREEN }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-44 w-[60%] opacity-60 md:h-full md:w-[55%] md:opacity-75"
        style={{ maskImage: FADE_LEFT, WebkitMaskImage: FADE_LEFT }}
      >
        <img
          {...PHOTO}
          // A soft background: phones are told 200px so they take the 640px copy.
          sizes="(min-width: 768px) 55vw, 200px"
          alt=""
          width={1536}
          height={1024}
          fetchPriority="high"
          decoding="async"
          className="h-full w-full object-cover"
          style={{ maskImage: FADE_BOTTOM, WebkitMaskImage: FADE_BOTTOM }}
        />
      </div>
      <div className="relative mx-auto max-w-7xl">
        <div className="relative px-4 pb-6 pt-6 md:py-14 lg:px-8">
          <h2 id="home-hero-title" className="max-w-[18rem] font-display text-[25px] font-bold leading-tight text-white [text-wrap:balance] md:max-w-xl md:text-5xl">
            All your packaging, one shop in Nairobi
          </h2>
          <p className="mt-2 max-w-[15rem] text-sm text-[#e9efe6] md:mt-4 md:max-w-none md:text-base">
            Cups, boxes, bags, cutlery and more. No minimum order.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3 md:flex md:flex-wrap md:items-center">
            <Link to="/products" className="col-span-2 inline-flex min-h-[50px] items-center justify-center rounded-full bg-[#e8c878] px-6 text-base font-bold text-[#1d1712] hover:brightness-105 md:min-h-[56px] md:px-11">
              Shop packaging
            </Link>
            <Link to="/combos" className={SECONDARY}>Browse combos</Link>
            <button type="button" onClick={() => openEnquiry()} className={SECONDARY}>Enquire from us</button>
          </div>
        </div>
      </div>
    </section>
  );
}
