import { ComboPicture } from "@/components/combos/ComboPicture";

/** Small combo thumbnail for staff screens: the combo's own picture, else a collage of its product photos (letter tiles only when there are none). */
export function ComboThumb({ name, pictureUrl, imageUrls, productNames = [], size = 48 }: {
  name: string; pictureUrl?: string | null; imageUrls?: ReadonlyArray<string> | null; productNames?: ReadonlyArray<string>; size?: number;
}) {
  const photos = (imageUrls ?? []).filter(Boolean);
  const items = photos.length > 0
    ? photos.map((u, i) => ({ name: productNames[i] ?? "", imageUrl: u }))
    : productNames.map((n) => ({ name: n, imageUrl: null }));
  return (
    <div data-testid="combo-thumb" style={{ width: size, height: size, borderRadius: 8, overflow: "hidden", flexShrink: 0 }}>
      <ComboPicture card={{ pictureUrl: pictureUrl ?? null, name }} items={items} />
    </div>
  );
}
