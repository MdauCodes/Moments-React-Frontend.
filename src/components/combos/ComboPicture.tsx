import { pictureSpec, type ComboCard, type ComboItemPreview, type PhotoTile } from "@/lib/combos";

function Tile({ t }: { t: PhotoTile }) {
  return t.url ? (
    <img src={t.url} alt="" loading="lazy" className="h-full w-full object-cover" />
  ) : (
    <div aria-hidden="true" data-testid="photo-initial" className="flex h-full w-full items-center justify-center bg-[#e8e4da] font-display text-2xl text-[#6b6a60]">{t.initial}</div>
  );
}

/** The combo's own picture, else a collage of its products' photos. Fills its box; give it a size. */
export function ComboPicture({ card, items, className = "" }: { card: Pick<ComboCard, "pictureUrl" | "name">; items: ReadonlyArray<Pick<ComboItemPreview, "name" | "imageUrl">>; className?: string }) {
  const spec = pictureSpec(card, items);
  if (spec.kind === "picture") {
    return <img src={spec.url} alt={card.name} loading="lazy" data-picture="own" className={`h-full w-full object-cover ${className}`} />;
  }
  const grid = spec.layout === "pair" ? "grid-cols-2" : spec.layout === "grid" ? "grid-cols-2 grid-rows-2" : "grid-cols-1";
  return (
    <div role="img" aria-label={card.name} data-picture="collage" data-layout={spec.layout} className={`grid h-full w-full gap-0.5 overflow-hidden bg-white ${grid} ${className}`}>
      {spec.tiles.length === 0 ? <div className="bg-[#e8e4da]" /> : spec.tiles.map((t, i) => <Tile key={i} t={t} />)}
    </div>
  );
}
