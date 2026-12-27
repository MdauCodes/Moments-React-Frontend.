import { NewPill } from "@/components/combos/NewPill";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import { toast } from "sonner";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { useCart } from "@/contexts/CartContext";
import { useSiteConfig } from "@/contexts/SiteConfigContext";
import { useEnquiry } from "@/contexts/EnquiryContext";
import { useComboList } from "@/hooks/useComboList";
import tradeDrinks from "@/assets/christmas/trade-drinks-baking-560.webp";
import tradeFood from "@/assets/christmas/trade-food-560.webp";
import tradeShops from "@/assets/christmas/trade-shops-farms-560.webp";
import tradeHotels from "@/assets/christmas/trade-hotels-delivery-560.webp";
import { HomeCombosSkeleton } from "@/components/combos/ComboSkeletons";
import { FamilySizeSwitch } from "@/components/combos/FamilySizeSwitch";
import { defaultMember, groupFamilies, qualifiesFreeDelivery, sizeLabel, whatsappAskHref, type ComboFamily } from "@/lib/comboFamilies";
import { aboutAttr } from "@/lib/tapContext";
import { firstFew, xmasKindNow, type ComboCard } from "@/lib/combos";
import { bannerHeadline, featuredBadge, featuredLine, homeMatches, kindOf, ksh } from "@/lib/homeCombos";

function chipClass(on: boolean) {
  return `inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium ${on ? "border-[#174d33] bg-[#174d33] text-white" : "border-[#cfe0d5] bg-white hover:bg-[#e8f1ea]"}`;
}

/** Small round trade picture for a business filter chip, by words in the kind's name. First match wins. */
const TRADE_PICTURES: [RegExp, string][] = [
  [/caf[eé]|coffee|juice|bak/i, tradeDrinks],
  [/restaurant|takeaway|food/i, tradeFood],
  [/shop|supermarket|retail|farm|honey|market/i, tradeShops],
  [/hotel|catering|event|gift/i, tradeHotels],
];
const tradePicture = (kind: string) => TRADE_PICTURES.find(([words]) => words.test(kind))?.[1] ?? null;

function Featured({ family }: { family: ComboFamily }) {
  const { addCombo } = useCart();
  const { whatsappNumber } = useSiteConfig();
  const [pickedId, setPickedId] = useState(defaultMember(family).id);
  const c = family.members.find((m) => m.id === pickedId) ?? defaultMember(family);
  const [adding, setAdding] = useState(false);
  const canBuy = c.price != null && c.inStock;
  async function add() {
    setAdding(true);
    const out = await addCombo(c.slug);
    setAdding(false);
    if (out.ok) toast.success(`${c.name} is in your cart.`);
    else toast.error(out.message ?? "Could not add this combo.");
  }
  const title = bannerHeadline(c);
  const details = featuredLine(c).slice(c.name.length).replace(/^ · /, "");
  return (
    <article aria-label={c.name} data-testid="home-featured" className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#f4e6c8] to-[#e3c991] md:grid md:grid-cols-2">
      <div className="relative aspect-[5/3] overflow-hidden rounded-3xl md:aspect-auto md:min-h-[408px]" data-testid="home-featured-picture">
        <div className="absolute inset-0">
          <ComboPicture key={c.id} card={c} items={c.itemsPreview ?? []} sizes="(min-width: 1024px) 340px, (min-width: 768px) 50vw, 100vw" />
        </div>
        <div className="absolute left-3 top-3 flex flex-wrap gap-2">
          <span className="rounded-full bg-[#9b3a22] px-3 py-1 text-xs font-bold text-white">{featuredBadge(c)}</span>
          <NewPill since={c.newSince} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-center p-4 sm:p-6">
        <h3 className="font-display text-xl font-bold leading-tight sm:text-2xl">{title}</h3>
        <p className="mt-2 text-sm text-[#3d3a30]">
          {title !== c.name && <><span className="font-semibold">{c.name}</span> · </>}
          {details}
        </p>
        <FamilySizeSwitch members={family.members} selectedId={c.id} onSelect={(m) => setPickedId(m.id)} className="mt-3" />
        {c.price != null && (
          <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-3xl font-bold">{ksh(c.price)}</span>
            {c.startingNormalTotal != null && c.startingNormalTotal > c.price && (
              <span className="text-sm text-[#6b6a60] line-through"><span className="sr-only">Normally </span>{ksh(c.startingNormalTotal)}</span>
            )}
            {c.saving != null && c.saving > 0 && <span className="text-sm font-bold text-[#9b3a22]">Save {ksh(c.saving)}</span>}
          </p>
        )}
        {qualifiesFreeDelivery(c) && <p className="mt-1 text-xs font-semibold text-[#1f6b45]" data-testid="free-delivery-tag">Free delivery in Nairobi CBD</p>}
        <button type="button" onClick={add} disabled={adding || !canBuy} className="mt-4 min-h-[48px] w-full rounded-full bg-[#174d33] px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60">
          {adding ? "Adding…" : "Add this combo to cart"}
        </button>
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5">
          <Link to={`/combos/${c.slug}`} aria-label={`See what is inside ${c.name}`} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[#174d33] underline underline-offset-4">
            See what is inside
          </Link>
          <a {...aboutAttr({ source: "COMBO", combos: [{ slug: c.slug }] })} href={whatsappAskHref(whatsappNumber, c)} target="_blank" rel="noopener noreferrer" aria-label={`Ask on WhatsApp about ${c.name} (${sizeLabel(c)})`} data-testid="home-whatsapp"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-sm font-semibold text-[#0f7266] underline underline-offset-4">Ask</a>
        </div>
      </div>
    </article>
  );
}

/** Home page "Combo deals for your shop": one featured combo, the others in a list, a search by kind of business. */
export function HomeCombos() {
  const { cards, error } = useComboList();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<string>("ALL");
  const [picked, setPicked] = useState<string | null>(null);
  const { whatsappNumber } = useSiteConfig();
  const { openEnquiry } = useEnquiry();

  const all = useMemo(() => cards ?? [], [cards]);
  const searched = useMemo(() => all.filter((c) => homeMatches(c, q)), [all, q]);
  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of searched) m.set(kindOf(c), (m.get(kindOf(c)) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => {
      const xa = xmasKindNow(a[0]), xb = xmasKindNow(b[0]);
      if (xa !== xb) return xa ? -1 : 1;
      return a[0] === "Other" ? 1 : b[0] === "Other" ? -1 : a[0].localeCompare(b[0]);
    });
  }, [searched]);
  const kindNow = kinds.some(([k]) => k === kind) ? kind : "ALL";
  const shown = useMemo(() => searched.filter((c) => kindNow === "ALL" || kindOf(c) === kindNow), [searched, kindNow]);
  const families = useMemo(() => groupFamilies(shown), [shown]);
  const first = families[0] ?? null;
  const featured = families.find((f) => f.key === picked) ?? first;
  const list = families.filter((f) => f.key !== featured?.key).map((f) => ({ f, c: defaultMember(f) }));
  const few = firstFew(list);
  const moreHref = kindNow === "ALL" ? "/combos" : `/combos?kind=${encodeURIComponent(kindNow)}`;

  const waiting = cards === null && !error;
  if (all.length === 0 && !waiting) return null;

  return (
    <section aria-labelledby="home-combos-title" data-testid="home-combos" className="mx-auto mt-6 max-w-7xl px-4 lg:px-8">
      <div className="rounded-3xl border border-[#e3dcc8] bg-[#fbf7ee] p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="home-combos-title" className="font-display text-2xl font-bold sm:text-3xl">Combo deals for your shop</h2>
            <p className="mt-1 text-sm text-muted-foreground">One set, everything you need, cheaper together.</p>
          </div>
          <Link to="/combos" className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#e8c878] px-5 text-sm font-bold text-[#1d1712] shadow-sm hover:brightness-105 sm:min-h-[48px] sm:px-7 sm:text-base">All combos <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" /></Link>
        </div>

        {waiting ? <HomeCombosSkeleton /> : (<>
        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_3fr] lg:items-start">
          <label className="relative block">
            <span className="sr-only">Kind of business</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setPicked(null); }} placeholder="What kind of business do you run? e.g. cafe, bakery, salon"
              className="w-full rounded-full border border-border bg-white py-3 pl-10 pr-4 text-sm" />
          </label>
          <div className="-m-1 flex min-w-0 gap-2 overflow-x-auto p-1 md:flex-wrap md:overflow-visible" role="group" aria-label="Filter by kind of business">
            <button type="button" aria-pressed={kindNow === "ALL"} onClick={() => { setKind("ALL"); setPicked(null); }} className={chipClass(kindNow === "ALL")}>All · {searched.length}</button>
            {kinds.map(([k, n]) => {
              const picture = tradePicture(k);
              return (
                <button key={k} type="button" aria-pressed={kindNow === k} onClick={() => { setKind(k); setPicked(null); }} className={`${chipClass(kindNow === k)} ${picture ? "!pl-2" : ""}`}>
                  {picture && <img src={picture} alt="" width={28} height={28} loading="lazy" decoding="async" className="h-7 w-7 rounded-full object-cover object-top" />}
                  {k} · {n}
                </button>
              );
            })}
          </div>
        </div>

        {families.length === 0 || !featured ? (
          <div className="mt-5 rounded-2xl border-2 border-dashed border-[#d8cfae] p-6 text-center" data-testid="home-combos-none">
            <p className="font-display text-xl font-bold">No combo for “{q.trim()}” yet.</p>
            <p className="mt-2 text-sm text-muted-foreground">Ask us to build one: tell us what you sell and we will put a set together for you.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <a href={`https://wa.me/${String(whatsappNumber ?? "").replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer" className="rounded-full bg-[#25d366] px-5 py-2.5 text-sm font-bold text-white">WhatsApp us</a>
              <button type="button" onClick={() => openEnquiry()} className="rounded-full border border-[#174d33] px-5 py-2.5 text-sm font-bold text-[#174d33]">Send an enquiry</button>
            </div>
            <button type="button" onClick={() => { setQ(""); setKind("ALL"); }} className="mt-4 text-sm font-semibold underline">Show all combos</button>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div>
              {first && featured.key !== first.key && (
                <p className="mb-3 rounded-xl border border-[#e3dcc8] bg-white px-4 py-2 text-sm" data-testid="home-showing">
                  Showing <b>{defaultMember(featured).name}</b>{" "}
                  <button type="button" onClick={() => setPicked(null)} className="font-semibold text-[#9b3a22] underline">Back to {defaultMember(first).name}</button>
                </p>
              )}
              <Featured key={featured.key} family={featured} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#6b6a60]">More combos, tap to see</h3>
              <div className="relative">
                <ul className="space-y-2" data-testid="home-combo-list">
                  {few.shown.map(({ f, c }) => (
                    <li key={f.key}>
                      <button type="button" onClick={() => setPicked(f.key)} aria-label={`See ${c.name}`} className="flex w-full items-center gap-3 rounded-xl border border-[#e3dcc8] bg-white p-2 text-left hover:shadow-md">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#e8e4da]"><ComboPicture card={c} items={c.itemsPreview ?? []} sizes="48px" /></div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{c.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{c.kind ? `For ${c.kind.toLowerCase()}` : "For any shop"}</p>
                        </div>
                        <div className="text-right">
                          {c.price != null && <p className="text-sm font-bold">{ksh(c.price)}</p>}
                          {c.saving != null && c.saving > 0 && <p className="text-xs font-semibold text-[#9b3a22]">Save {ksh(c.saving)}</p>}
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
                {few.more && <div aria-hidden="true" data-testid="home-combo-fade" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-[#fbf7ee]/0 via-[#fbf7ee]/80 to-[#fbf7ee]" />}
              </div>
              {few.more && (
                <Link to={moreHref} data-testid="home-see-more" className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-full border border-[#174d33] bg-white px-5 text-sm font-bold text-[#174d33] hover:bg-[#e8f1ea]">
                  Browse more combos
                </Link>
              )}
            </div>
          </div>
        )}
        </>)}
      </div>
    </section>
  );
}
