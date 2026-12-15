import { pictureSpec, type ComboCard, type ComboItemPreview, type PhotoTile } from "@/lib/combos";
import { sizedImage } from "@/lib/cloudinaryImage";
import { LoadingImg } from "@/components/combos/LoadingImg";

/** How wide a combo picture shows when the caller does not say: small, so a forgotten `sizes`
 *  costs a soft thumbnail at worst, never the 2.5 MB original. */
export const COMBO_THUMB_SIZES = "64px";

function Tile({ t, sizes }: { t: PhotoTile; sizes: string }) {
  return t.url ? (
    <LoadingImg {...sizedImage(t.url, sizes, 240)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
  ) : (
    <div aria-hidden="true" data-testid="photo-initial" className="flex h-full w-full items-center justify-center bg-[#e8e4da] font-display text-2xl text-[#6b6a60]">{t.initial}</div>
  );
}

/** The combo's own picture, else a collage of its products' photos. Fills its box; give it a size.
 *  `sizes` says how wide the box shows on screen (an <img sizes> value), so phones load a small copy;
 *  collage tiles ask for the same width, which keeps them sharp. */
export function ComboPicture({ card, items, className = "", sizes = COMBO_THUMB_SIZES }: { card: Pick<ComboCard, "pictureUrl" | "name">; items: ReadonlyArray<Pick<ComboItemPreview, "name" | "imageUrl">>; className?: string; sizes?: string }) {
  const spec = pictureSpec(card, items);
  if (spec.kind === "picture") {
    return <LoadingImg {...sizedImage(spec.url, sizes)} alt={card.name} loading="lazy" decoding="async" data-picture="own" className={`h-full w-full object-cover ${className}`} />;
  }
  const grid = spec.layout === "pair" ? "grid-cols-2 grid-rows-1" : spec.layout === "grid" ? "grid-cols-2 grid-rows-2" : "grid-cols-1 grid-rows-1";
  return (
    <div role="img" aria-label={card.name} data-picture="collage" data-layout={spec.layout} className={`grid h-full w-full gap-0.5 overflow-hidden bg-white [&>*]:min-h-0 [&>*]:min-w-0 ${grid} ${className}`}>
      {spec.tiles.length === 0 ? <div className="bg-[#e8e4da]" /> : spec.tiles.map((t, i) => <Tile key={i} t={t} sizes={sizes} />)}
    </div>
  );
}
