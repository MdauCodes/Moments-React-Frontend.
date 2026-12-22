import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, type Segment } from "@/services/api";
import { altForSegment, imageForSegment } from "@/lib/segmentImages";
import { responsiveSegmentImage } from "@/lib/segmentImagesSmall";

/** How many tiles show before "See all". */
const FIRST = 6;
const ZOOM_SECONDS = 9;
const FRAME_STEP_SECONDS = 2.5;

// Transform and opacity only. At rest a photo is its normal size and the frame is hidden, so both the
// phone's "reduce motion" and the site's own switch (.a11y-reduce-motion) land on a still page.
const TILE_CSS = `
@keyframes mpk-cat-zoom { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.08); } }
@keyframes mpk-cat-frame { 0% { opacity: 0; } 3% { opacity: 1; } 14% { opacity: 1; } 17%, 100% { opacity: 0; } }
.mpk-cat-photo { animation: mpk-cat-zoom ${ZOOM_SECONDS}s ease-in-out infinite; }
.mpk-cat-frame { opacity: 0; animation: mpk-cat-frame ${FIRST * FRAME_STEP_SECONDS}s linear infinite; }
.a11y-reduce-motion .mpk-cat-photo, .a11y-reduce-motion .mpk-cat-frame { animation: none !important; }
@media (prefers-reduced-motion: reduce) { .mpk-cat-photo, .mpk-cat-frame { animation: none !important; } }`;

const NAME =
  "absolute inset-x-0 bottom-0 break-words bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pb-2.5 pt-8 text-sm font-bold leading-tight text-white";

function Tile({ seg, index, moving, big }: { seg: Segment; index: number; moving: boolean; big?: boolean }) {
  return (
    <Link
      to={`/products?segmentId=${seg.id}`}
      className={`relative block h-full overflow-hidden rounded-2xl bg-[#1b3427] ${big ? "aspect-[3/2] lg:aspect-auto" : "aspect-[3/2]"}`}
    >
      <img
        {...responsiveSegmentImage(imageForSegment(seg.name, index))}
        sizes="(min-width: 1024px) 400px, (min-width: 768px) 33vw, 45vw"
        alt={altForSegment(seg.name)}
        width={400}
        height={267}
        loading={index < 2 ? "eager" : "lazy"}
        decoding="async"
        className={`absolute inset-0 h-full w-full object-cover ${moving ? "mpk-cat-photo" : ""}`}
        style={moving ? { animationDelay: `${index * 1.5}s` } : undefined}
      />
      <span className={`${NAME} ${big ? "lg:text-lg" : ""}`}>{seg.name}</span>
      {moving && (
        <span
          aria-hidden="true"
          className="mpk-cat-frame pointer-events-none absolute inset-0 rounded-2xl border-[3px] border-[#e8c878]"
          style={{ animationDelay: `${index * FRAME_STEP_SECONDS}s` }}
        />
      )}
    </Link>
  );
}

/** "Shop by category": big photo tiles, six first, the rest behind "See all". */
export function CategoryTiles() {
  const [segments, setSegments] = useState<Segment[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let cancelled = false;
    api
      .getSegments()
      .then((data) => !cancelled && setSegments(data))
      .catch(() => !cancelled && setSegments([]));
    return () => {
      cancelled = true;
    };
  }, []);

  if (segments && segments.length === 0) return null;
  const first = (segments ?? []).slice(0, FIRST);
  const rest = (segments ?? []).slice(FIRST);
  // On a computer: a big tile at each end and four small ones between (only when there are six).
  const mosaic = segments === null || first.length === FIRST;
  const grid = `grid grid-cols-2 gap-2 md:grid-cols-3 ${mosaic ? "lg:grid-cols-[2fr_1fr_1fr_2fr]" : "lg:grid-cols-4"}`;
  const place = (i: number) =>
    !mosaic ? "" : i === 0 ? "lg:col-start-1 lg:row-start-1 lg:row-span-2" : i === 5 ? "lg:col-start-4 lg:row-start-1 lg:row-span-2" : "";

  return (
    <nav aria-label="Shop by category" className="mx-auto max-w-7xl px-4 pt-4 lg:px-8">
      <style>{TILE_CSS}</style>
      <div className="flex min-h-[44px] items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-foreground sm:text-2xl">Shop by category</h2>
        {rest.length > 0 && (
          <button
            type="button"
            aria-expanded={all}
            aria-controls="home-more-categories"
            onClick={() => setAll((v) => !v)}
            className="min-h-[44px] min-w-[44px] shrink-0 text-sm font-semibold text-[#9b3a22] hover:underline"
          >
            {all ? "Show fewer" : "See all"}{" "}
            <span className="sr-only lg:not-sr-only">categories</span>
          </button>
        )}
      </div>
      <ul className={`mt-2 ${grid}`} data-testid="home-category-tiles">
        {segments === null
          ? Array.from({ length: FIRST }, (_, i) => (
              <li key={i} aria-hidden="true" className={place(i)}>
                <div className="shimmer aspect-[3/2] h-full w-full rounded-2xl" />
              </li>
            ))
          : first.map((seg, i) => (
              <li key={seg.id} className={`min-w-0 ${place(i)}`}>
                <Tile seg={seg} index={i} moving big={mosaic && (i === 0 || i === 5)} />
              </li>
            ))}
      </ul>
      {rest.length > 0 && (
        <ul id="home-more-categories" hidden={!all} className={`mt-2 grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-6 ${all ? "grid" : "hidden"}`}>
          {rest.map((seg, i) => (
            <li key={seg.id} className="min-w-0">
              <Tile seg={seg} index={i + FIRST} moving={false} />
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
