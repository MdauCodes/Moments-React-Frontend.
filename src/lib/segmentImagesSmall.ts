// 640px-wide copies of the category photos, so phones do not download the full-size files.
// Copies live in src/assets/categories/640 under the same file names.
const FULL = import.meta.glob<string>("../assets/categories/*.webp", { eager: true, import: "default" });
const SMALL = import.meta.glob<string>("../assets/categories/640/*.webp", { eager: true, import: "default" });

const small = new Map<string, { copy: string; width: number }>();
for (const [path, url] of Object.entries(FULL)) {
  const copy = SMALL[path.replace("/categories/", "/categories/640/")];
  // The older cat-* stock photos are 896px wide, the segment photos about 1536px.
  if (copy) small.set(url, { copy, width: path.includes("/cat-") ? 896 : 1536 });
}

/** `src` and `srcSet` for a category photo (a URL from imageForSegment). Always give `sizes` with it. */
export function responsiveSegmentImage(url: string): { src: string; srcSet?: string } {
  const found = small.get(url);
  return found ? { src: found.copy, srcSet: `${found.copy} 640w, ${url} ${found.width}w` } : { src: url };
}
