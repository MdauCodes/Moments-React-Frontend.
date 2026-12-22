import type { ReactNode } from "react";
import { RAIL_ITEM, RAIL_ITEM_PRODUCT } from "@/components/combos/CardRail";
import { ProductCardSkeleton } from "@/components/ProductCardSkeleton";

/** Grey moving shapes shown while combos load, in the shape and size of what is coming, so nothing jumps when it arrives. */
function Bar({ className = "" }: { className?: string }) {
  return <div className={`shimmer rounded-md ${className}`} />;
}

/** Says it once to a screen reader; the shapes themselves are hidden from it. */
function Loading({ words, className, children }: { words: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" data-testid="combo-loading" className={className}>
      <span className="sr-only">{words}</span>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Same boxes as ComboListCard. */
export function ComboCardSkeleton({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col overflow-hidden rounded-3xl border border-[#d8e4db] bg-white shadow-sm ${className}`}>
      <div className="shimmer aspect-[4/3] w-full" />
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <Bar className="h-4 w-1/3" />
        <Bar className="h-6 w-4/5" />
        <Bar className="h-4 w-1/2" />
        <Bar className="h-4 w-full" />
        <Bar className="mt-2 h-6 w-2/5" />
        <div className="mt-2 flex gap-2"><Bar className="h-11 flex-1 !rounded-full" /><Bar className="h-11 w-20 !rounded-full" /></div>
      </div>
    </div>
  );
}

function Chips({ n }: { n: number }) {
  return <div className="flex flex-wrap gap-2">{times(n).map((i) => <Bar key={i} className={`h-9 !rounded-full ${["w-16", "w-28", "w-24", "w-32"][i % 4]}`} />)}</div>;
}

/** The Combos page: the filter chips, then six cards. */
export function CombosPageSkeleton() {
  return (
    <Loading words="Loading combos…">
      <Chips n={6} />
      <Bar className="mt-4 h-6 w-64 max-w-full" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{times(6).map((i) => <ComboCardSkeleton key={i} />)}</div>
    </Loading>
  );
}

/** Inside the home page section, under its real heading. */
export function HomeCombosSkeleton() {
  return (
    <Loading words="Loading combos…" className="mt-4">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_3fr] lg:items-start"><Bar className="h-12 w-full !rounded-full" />
        <div className="flex gap-2 overflow-hidden md:flex-wrap lg:min-h-[96px] lg:content-start">{["w-16", "w-60", "w-44", "w-56", "w-40"].map((w, i) => <Bar key={i} className={`h-11 shrink-0 !rounded-full ${w}`} />)}</div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#f4e6c8] to-[#e3c991] md:grid md:grid-cols-2 [&_.shimmer]:bg-white/50">
          <Bar className="aspect-[5/3] w-full !rounded-3xl md:aspect-auto md:min-h-[408px]" />
          <div className="flex flex-col justify-center p-4 sm:p-6">
            <Bar className="h-7 w-4/5" />
            <Bar className="mt-3 h-4 w-3/5" />
            <Bar className="mt-4 h-9 w-40" />
            <Bar className="mt-4 h-12 w-full !rounded-full" />
            <Bar className="mx-auto mt-3 h-4 w-32" />
          </div>
        </div>
        <div className="space-y-2">
          <Bar className="mb-2 h-4 w-40" />
          {times(5).map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl border border-[#e3dcc8] bg-white p-2">
              <Bar className="h-12 w-12 !rounded-lg" />
              <div className="flex-1 space-y-2"><Bar className="h-4 w-3/5" /><Bar className="h-3 w-2/5" /></div>
              <Bar className="h-4 w-16" />
            </div>
          ))}
          <Bar className="!mt-3 h-11 w-full !rounded-full" />
        </div>
      </div>
    </Loading>
  );
}

/** One row of combo cards or product cards. */
export function RailSkeleton({ words, products = false }: { words: string; products?: boolean }) {
  return (
    <Loading words={words}>
      <CardRailShapes>{times(4).map((i) => (
        <li key={i} className={products ? RAIL_ITEM_PRODUCT : RAIL_ITEM}>
          {products ? <div className="grid w-full"><ProductCardSkeleton /></div> : <ComboCardSkeleton className="w-full" />}
        </li>
      ))}</CardRailShapes>
    </Loading>
  );
}

function CardRailShapes({ children }: { children: ReactNode }) {
  return <ul className="mt-5 flex gap-3 overflow-hidden pb-2 sm:gap-5">{children}</ul>;
}

/** The big combo banner, as on the Deals page and at the top of a combo. */
function BannerShapes() {
  return (
    <div className="grid gap-5 overflow-hidden rounded-3xl border border-[#e3dcc8] bg-[#fbf7ee] p-5 sm:p-8 lg:grid-cols-2">
      <div className="space-y-4">
        <Bar className="h-6 w-28 !rounded-full" />
        <Bar className="h-10 w-4/5" />
        <Bar className="h-4 w-3/5" />
        <Bar className="h-4 w-2/3" />
        <Bar className="h-9 w-40" />
      </div>
      <Bar className="aspect-[16/10] w-full !rounded-2xl" />
    </div>
  );
}

export function ComboBannerSkeleton() {
  return <Loading words="Loading combos…"><BannerShapes /></Loading>;
}

function RowShapes({ n }: { n: number }) {
  return (
    <div className="divide-y divide-[#e7dfcd] rounded-2xl border border-[#e2d8c3] bg-white">
      {times(n).map((i) => (
        <div key={i} className="flex items-center gap-3 p-3">
          <Bar className="h-12 w-12 shrink-0 !rounded-lg" />
          <div className="flex-1 space-y-2"><Bar className="h-4 w-3/5" /><Bar className="h-8 w-28 !rounded-full" /></div>
          <Bar className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/** One combo's page: banner, its products, the total card. */
export function ComboPageSkeleton() {
  return (
    <Loading words="Loading this combo…" className="mx-auto max-w-6xl px-5 pb-10 pt-4 lg:px-8">
      <div className="flex min-h-[44px] items-center"><Bar className="h-4 w-20" /></div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-4 lg:grid-cols-5 lg:grid-rows-[auto_1fr]">
        <div className="lg:col-span-3 lg:col-start-1 lg:row-start-1"><div className="shimmer aspect-[3/2] w-full rounded-2xl" /></div>
        <div className="lg:col-span-2 lg:col-start-4 lg:row-span-2 lg:row-start-1">
          <div className="space-y-2 lg:rounded-2xl lg:border lg:border-forest/20 lg:bg-card lg:p-5">
            <Bar className="h-8 w-4/5" />
            <Bar className="h-4 w-full" />
            <Bar className="h-9 w-1/2" />
            <Bar className="h-10 w-full !rounded-xl" />
            <Bar className="hidden h-[52px] w-full !rounded-full lg:block" />
          </div>
        </div>
        <div className="lg:col-span-3 lg:col-start-1 lg:row-start-2"><Bar className="mb-2 h-6 w-36" /><RowShapes n={4} /></div>
      </div>
    </Loading>
  );
}

/** The lines of a combo whose products can be changed. */
export function ComboLinesSkeleton({ words }: { words: string }) {
  return <Loading words={words}><RowShapes n={4} /></Loading>;
}

/** The short list of other brands that opens under a product. */
export function SwapListSkeleton() {
  return <Loading words="Loading the other choices…" className="p-2"><div className="space-y-2">{times(3).map((i) => <Bar key={i} className="h-9 w-full" />)}</div></Loading>;
}
