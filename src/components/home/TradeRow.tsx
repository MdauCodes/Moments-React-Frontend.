import { Link } from "react-router-dom";
import food from "@/assets/christmas/trade-food-560.webp";
import drinks from "@/assets/christmas/trade-drinks-baking-560.webp";
import shops from "@/assets/christmas/trade-shops-farms-560.webp";
import hotels from "@/assets/christmas/trade-hotels-delivery-560.webp";

const TRADES = [
  { label: "Restaurants and takeaways", line: "Deli boxes, burger boxes, foil trays", img: food, kind: "restaurant,takeaway,food" },
  { label: "Cafes, juice bars and bakeries", line: "Cups, lids, carriers, cake boxes", img: drinks, kind: "cafe,coffee,juice,bak" },
  { label: "Shops, markets and farms", line: "Carrier bags, ziplocks, honey jars", img: shops, kind: "shop,supermarket,retail,farm,honey,market" },
  { label: "Hotels, delivery and gifts", line: "Plates, cutlery, parcels, gift bags", img: hotels, kind: "hotel,catering,event,gift" },
];

export function TradeRow() {
  return (
    <section id="for-your-business" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-6 lg:px-8">
      <h2 className="font-display text-2xl font-semibold text-foreground md:text-3xl">Packaging for your business</h2>
      <p className="mt-1 text-sm text-muted-foreground">Pick your trade to see the combos made for it.</p>
      <div className="-mx-4 mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0">
        {TRADES.map((t) => (
          <Link
            key={t.label}
            to={`/combos?kind=${t.kind}`}
            className="w-[72%] shrink-0 snap-start overflow-hidden rounded-2xl bg-[#173023] text-white md:w-auto"
          >
            <img src={t.img} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
            <div className="p-3">
              <p className="font-semibold">{t.label}</p>
              <p className="mt-0.5 text-xs text-white/80">{t.line}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
