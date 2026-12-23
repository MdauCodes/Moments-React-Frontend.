// The Christmas offers by trade, shown by ChristmasBar.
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
