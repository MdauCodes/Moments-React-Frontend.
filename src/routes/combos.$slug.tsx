import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { SiteLayout } from "@/components/SiteLayout";
import { ComboProductsTable, type ProductRow, type SwapPicked } from "@/components/combos/ComboProductsTable";
import { ComboPageLayout } from "@/components/combos/ComboPageLayout";
import type { InsideRow } from "@/components/combos/ComboPageInside";
import { EditableCombo } from "@/components/combos/EditableCombo";
import { MoreCombos } from "@/components/combos/MoreCombos";
import { ComboPageSkeleton } from "@/components/combos/ComboSkeletons";
import { RelatedCombos } from "@/components/combos/RelatedCombos";
import { RelatedProducts } from "@/components/combos/RelatedProducts";
import { ComboKindExtras } from "@/components/combos/ComboExtras";
import { ArrowLeftRight } from "lucide-react";
import { shouldAutoAdd } from "@/lib/comboAddLink";
import { useCart } from "@/contexts/CartContext";
import { comboApi, ComboApiError } from "@/services/comboApi";
import { isRefusal,
  amountText, cardUnavailableText, cartParam, leftOutText, pickableCount, swappedNote, figuresFromCard, figuresFromResult, noDiscountText, wantsAutoAdd,
  type ComboDetail, type ComboFigures, type LineInput,
} from "@/lib/combos";
import { swapHeadline } from "@/lib/comboSwapRules";
import { useTapContext } from "@/lib/tapContext";

const ENDED_TEXT = "This combo has ended";
const NOT_AVAILABLE_TEXT = "This combo is not available";
const TRY_AGAIN_TEXT = "We could not load this combo just now.";
const PRICE_ERROR_TEXT = "We could not work out the price. Please try again.";

/** One product slot as shown now (starts as the combo's own product). */
interface Slot {
  comboItemId: string;
  productId: string;
  packQuantity: number;
  quantity: number;
  name: string;
  packName: string | null;
  /** The product's raw unit name ("PKT", "PCS"), or null. */
  unit: string | null;
  inStock: boolean;
  /** False when that pack is no longer sold: shown, but the combo cannot be bought. */
  packSold: boolean;
  lineTotal: number | null;
  needsSwap: boolean;
  /** The server's words when this line gets no combo discount (never discounted, own discount). */
  noOffer: string | null;
  imageUrl: string | null;
  unitPrice: number | null;
  replacementCount: number;
  /** Set when this product stands in for another that is out right now. */
  autoSwappedFrom: string | null;
  /** The combo saving on this line (from the price answer). */
  share: number | null;
  /** The least of this line: the combo's own amount, in this pack. */
  minQuantity: number;
  /** False when one more would go past stock. */
  moreAllowed: boolean;
}

function ComboDetailPage() {
  const { slug = "" } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { addCombo } = useCart();
  const [detail, setDetail] = useState<ComboDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [tries, setTries] = useState(0);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [figures, setFigures] = useState<ComboFigures | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [sellable, setSellable] = useState(true);
  const [pricing, setPricing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  // Pricing failed after an edit (not the same as out of stock), and the store's own words when it says the combo cannot be bought.
  const [priceError, setPriceError] = useState<string | null>(null);
  const [priceRefused, setPriceRefused] = useState(false);
  const [priceRetry, setPriceRetry] = useState(0);
  const [blockReason, setBlockReason] = useState<string | null>(null);
  const autoRan = useRef(false);
  const firstSig = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    setError(null);
    setGone(false);
    // nothing from the last combo carries over
    setSlots([]);
    setFigures(null);
    setUnavailable(null);
    setSellable(true);
    setPricing(false);
    setAdded(false);
    setPriceError(null);
    setBlockReason(null);
    firstSig.current = null;
    comboApi.detail(slug).then((d) => {
      if (cancelled) return;
      setDetail(d);
      document.title = `${d.combo.name} · Moments Packaging`;
      setFigures(figuresFromCard(d.combo));
      setUnavailable(d.combo.price == null || d.items.some((i) => !i.packSold) ? cardUnavailableText({ ...d.combo, inStock: true }) ?? "This combo cannot be bought right now." : null);
      setSlots(d.items.map((i, n) => ({
        comboItemId: i.comboItemId, productId: i.productId, packQuantity: i.packQuantity ?? 1, quantity: i.quantity, name: i.productName,
        packName: i.packName, unit: i.unit ?? null, inStock: i.inStock, packSold: i.packSold, lineTotal: i.lineTotal ?? null, needsSwap: i.needsSwap,
        noOffer: null, imageUrl: i.imageUrl ?? null, unitPrice: i.unitPrice ?? null, autoSwappedFrom: i.autoSwappedFrom ?? null, replacementCount: d.combo.itemsPreview?.[n]?.replacementCount ?? pickableCount(i.inStockReplacements),
        share: null, minQuantity: i.minQuantity ?? i.quantity, moreAllowed: true,
      })));
    }).catch((e) => {
      if (cancelled) return;
      // The store says ENDED (410) for an over combo; an older store says 404 "Combo not found: slug". Say it in plain words either way.
      const ended = e instanceof ComboApiError && (e.status === 410 || e.code === "COMBO_ENDED" || e.data?.comboStatus === "ENDED");
      const missing = e instanceof ComboApiError && e.status === 404;
      // Only 404 and 410 mean the combo is gone. A busy or broken store (500, 503, no answer) is not that: offer Try again.
      if (!ended && !missing) { setError(TRY_AGAIN_TEXT); setGone(false); return; }
      setError(ended ? ENDED_TEXT : NOT_AVAILABLE_TEXT);
      setGone(true);
      // An old link (an ad, an email, a bookmark) must never leave the customer on a dead end: send them to all
      // combos, with a short note there. The ad tags are not carried over: the first landing already recorded
      // them, and carrying them would count the visit twice.
      navigate("/combos", { replace: true, state: { goneCombo: ended ? "ENDED" : "MISSING" } });
    });
    return () => { cancelled = true; };
  }, [slug, tries]);

  const linesOf = (s: Slot[]): LineInput[] => s.map((x) => ({ comboItemId: x.comboItemId, productId: x.productId, packQuantity: x.packQuantity, quantity: x.quantity }));
  const blocked = unavailable != null || slots.some((s) => !s.inStock || !s.packSold) || !sellable || figures == null;
  const cannotAdd = blocked || priceError != null;
  const blockedText = unavailable ?? (slots.some((s) => !s.packSold) ? "A pack in this combo is no longer sold." : blockReason ?? "A product is out of stock. Swap it to add this combo.");

  // An editable combo's lines live in EditableCombo, which answers for itself. Lines are sent only once changed.
  useTapContext(() => {
    if (detail?.combo.editable) return null;
    const start: LineInput[] = (detail?.items ?? []).map((i) => ({ comboItemId: i.comboItemId, productId: i.productId, packQuantity: i.packQuantity ?? 1, quantity: i.quantity }));
    const now = linesOf(slots);
    const edited = slots.length > 0 && JSON.stringify(now) !== JSON.stringify(start);
    return { source: "COMBO", combos: [{ slug, ...(edited ? { lines: now } : {}) }] };
  });

  // Amounts and swaps are priced by the store a moment after the last change (a few quick taps make one call).
  const sig = JSON.stringify(linesOf(slots));
  useEffect(() => {
    if (!detail || slots.length === 0) return;
    // the first call only fills in each line's saving and stock limit: it stays quiet if it fails
    const quiet = firstSig.current == null;
    firstSig.current = sig;
    let cancelled = false;
    setPricing(true);
    const t = window.setTimeout(() => {
      comboApi.price(slug, linesOf(slots)).then((answer) => {
        if (cancelled) return;
        const { result } = answer;
        setFigures(figuresFromResult(result));
        setPriceError(null);
        setBlockReason(answer.canBuy === false ? answer.reason?.trim() || null : null);
        setSellable(result.sellable && answer.canBuy !== false);
        setSlots((prev) => prev.map((s, i) => {
          const line = result.lines[i];
          return {
            ...s,
            lineTotal: line ? line.lineTotal : s.lineTotal,
            share: line ? line.share : s.share,
            noOffer: line?.noDiscountReason ?? null,
            moreAllowed: answer.lines?.[i]?.moreAllowed !== false,
            inStock: !result.unavailableProducts.includes(s.productId),
          };
        }));
      }).catch((e) => {
        if (cancelled || quiet) return;
        // a refusal (4xx) says what to change; trying the same again would not help
        const refused = isRefusal(e);
        setPriceRefused(refused);
        setPriceError(refused ? e.message : PRICE_ERROR_TEXT);
      }).finally(() => { if (!cancelled) setPricing(false); });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(t); };
    // sig stands for the lines
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, slug, detail, priceRetry]);

  // Once the amounts or products change after adding (or this is another combo), the button is Add to cart again.
  useEffect(() => { setAdded(false); }, [sig, slug]);

  function onQuantity(index: number, quantity: number) {
    setSlots((prev) => prev.map((s, i) => (i === index ? { ...s, quantity: Math.max(s.minQuantity, quantity) } : s)));
  }

  function onSwap(index: number, to: SwapPicked) {
    const item = detail?.items[index];
    setSlots((prev) => prev.map((s, i) => {
      if (i !== index) return s;
      const back = !!item && to.productId === item.productId && to.packQuantity === (item.packQuantity ?? 1);
      // the least in the new pack: the combo's own amount, counted in pieces
      const slotPieces = (item?.minQuantity ?? item?.quantity ?? s.quantity) * (item?.packQuantity ?? 1);
      return {
        ...s, productId: to.productId, packQuantity: to.packQuantity, quantity: to.quantity, name: to.name, packName: to.packName, unit: to.unit ?? null,
        imageUrl: to.imageUrl, unitPrice: to.unitPrice, inStock: true, packSold: true, needsSwap: false,
        lineTotal: to.unitPrice != null ? to.unitPrice * to.quantity : null, share: null,
        autoSwappedFrom: back ? item?.autoSwappedFrom ?? null : null,
        minQuantity: Math.max(1, Math.ceil(slotPieces / Math.max(1, to.packQuantity))),
      };
    }));
  }

  async function add(toCart = false) {
    if (!detail) return;
    setAdding(true);
    const out = await addCombo(slug, linesOf(slots));
    setAdding(false);
    if (out.ok) {
      setAdded(true);
      if (out.note) toast.warning(out.note); else toast.success(`${detail.combo.name} is in your cart.`);
      if (toCart) navigate("/cart");
    } else {
      toast.error(out.message ?? "Could not add this combo.");
    }
  }

  // ?add=1 (email links): add the combo as the page shows it, then go to the cart. Runs once; the param is dropped first so Back or reload never adds again.
  useEffect(() => {
    if (autoRan.current || !detail || !wantsAutoAdd(search)) return;
    autoRan.current = true;
    navigate(`/combos/${slug}`, { replace: true });
    if (!shouldAutoAdd(search, { loaded: true, blocked })) {
      toast.error(unavailable ?? (slots.some((s) => !s.packSold) ? "A pack in this combo is no longer sold." : "A product is out of stock. Swap it to add this combo."));
      return;
    }
    void add(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, slots]);

  if (error) {
    return (
      <SiteLayout>
        <section className="mx-auto max-w-3xl px-5 py-16 text-center" data-testid="combo-gone">
          <h1 className={`font-display text-2xl ${gone ? "" : "text-destructive"}`}>{error}</h1>
          {gone && <p className="mt-2 text-sm text-muted-foreground">Here are other combos you can order today.</p>}
          {!gone && <button type="button" onClick={() => setTries((n) => n + 1)} className="mt-5 mr-3 inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90" data-testid="combo-try-again">Try again</button>}
          <Link to="/combos" className="mt-5 inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90">See all combos</Link>
        </section>
        {gone && <MoreCombos currentSlug={slug} />}
      </SiteLayout>
    );
  }
  if (!detail) {
    return <SiteLayout><ComboPageSkeleton /></SiteLayout>;
  }
  const c = detail.combo;
  const leftOut = leftOutText(detail.leftOut ?? c.leftOut);
  const swapWords = swapHeadline(c.swapBrands, c.swapSlots ?? slots.filter((s) => s.replacementCount > 0).length);
  const flexLine = [swapWords, "Take more of anything"].filter(Boolean).join(" · ");
  const rows: ProductRow[] = slots.map((s, i) => {
    const item = detail.items[i];
    return {
      key: s.comboItemId, comboItemId: s.comboItemId, productId: s.productId, packQuantity: s.packQuantity, name: s.name,
      packName: s.packName, unit: s.unit, imageUrl: s.imageUrl, unitPrice: s.unitPrice, quantity: s.quantity, lineTotal: s.lineTotal,
      saving: s.share, percent: s.share == null && !s.noOffer ? figures?.percent ?? c.percent ?? null : null,
      lowest: s.minQuantity, moreAllowed: s.moreAllowed,
      note: !s.packSold ? "This pack is no longer sold. Swap it to add the combo."
        : !s.inStock ? "Out of stock. Swap it to add the combo."
        : swappedNote(s.autoSwappedFrom) ?? (s.noOffer ? `No combo discount: ${noDiscountText(s.noOffer)}` : null),
      warn: !s.inStock || !s.packSold,
      slot: item ? { quantity: item.minQuantity ?? item.quantity, packQuantity: item.packQuantity ?? 1 } : null,
      original: item ? { productId: item.productId, packQuantity: item.packQuantity ?? 1, name: item.productName, unitPrice: item.unitPrice ?? null, imageUrl: item.imageUrl, packName: item.packName, unit: item.unit ?? null } : null,
    };
  });

  const inside: InsideRow[] = slots.map((s) => {
    const amount = amountText(s.quantity, s.packName, s.packQuantity, s.unit);
    const warn = !s.packSold ? "This pack is no longer sold. Swap it to add the combo." : !s.inStock ? "Out of stock. Swap it to add the combo." : null;
    const stands = swappedNote(s.autoSwappedFrom);
    return {
      key: s.comboItemId, name: s.name, imageUrl: s.imageUrl, lineTotal: s.lineTotal,
      amount: amount.inside ? `${amount.main}, ${amount.inside}` : amount.main,
      notes: [...(warn ? [{ text: warn, warn: true }] : []), ...(stands ? [{ text: stands }] : []), ...(s.noOffer ? [{ text: `No combo discount: ${noDiscountText(s.noOffer)}` }] : [])],
    };
  });
  const needs = cartParam(search) != null || !sellable || (priceError != null && priceRefused) || slots.some((s) => !s.inStock || !s.packSold || s.needsSwap);

  return (
    <SiteLayout>
      {c.editable ? (
        <EditableCombo key={`${slug}:${cartParam(search) ?? ""}`} detail={detail} slug={slug} cartId={cartParam(search)} />
      ) : (
        <ComboPageLayout card={c} description={detail.description} items={inside} inside={inside} rules={detail.rules}
          leftOut={leftOut} needs={needs}
          price={figures && !priceError ? { total: figures.total, old: figures.normalTotal, percent: figures.percent, saving: figures.saving } : null}
          status={
            <>
              {priceError && figures ? (
                <div role="alert" className="mt-3" data-testid="combo-price-error">
                  <p className="text-sm font-semibold text-destructive">{priceError}</p>
                  {!priceRefused && <button type="button" onClick={() => setPriceRetry((n) => n + 1)} className="mt-2 min-h-[44px] rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary" data-testid="price-retry">Try again</button>}
                </div>
              ) : !figures ? (
                <p className="mt-3 text-sm font-semibold text-destructive" data-testid="combo-unavailable">{unavailable ?? "This combo cannot be bought right now."}</p>
              ) : blocked ? (
                <p className="mt-3 text-sm font-semibold text-destructive">{blockedText}</p>
              ) : null}
            </>
          }
          action={{ verb: "Add to cart", busyLabel: adding ? "Adding…" : null, disabled: cannotAdd || adding || pricing || !figures, onClick: () => void add(), added }}
          controls={
            <>
              {flexLine && (
                <p className="mb-2 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-[#e8c878]/30 px-3.5 py-1.5 text-sm font-semibold text-[#174d33]" data-testid="swap-headline">
                  <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />{flexLine}
                </p>
              )}
              <p className="mb-2 text-sm text-muted-foreground">Change an amount or swap a brand. The total updates as you go.</p>
              <ComboProductsTable slug={slug} rows={rows} disabled={adding} onQuantity={onQuantity} onSwap={onSwap} />
              {/* said again here: on a phone the price card with these words is off screen while editing */}
              {(priceError || (figures && blocked)) && <p className="mt-3 text-sm font-semibold text-destructive" data-testid="message-near">{priceError ?? blockedText}</p>}
              {priceError && !priceRefused && <button type="button" onClick={() => setPriceRetry((n) => n + 1)} className="mt-2 min-h-[44px] rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary" data-testid="price-retry-near">Try again</button>}
            </>
          } />
      )}
      <ComboKindExtras whoFor={detail.kind?.whoFor} faqs={detail.kind?.faqs} />
      <RelatedCombos current={c} />
      <RelatedProducts items={c.itemsPreview ?? []} />
    </SiteLayout>
  );
}

/** A new combo starts afresh: nothing from the last one (amounts, swaps, prices, "added") carries over. */
function ComboDetailRoute() {
  const { slug = "" } = useParams();
  return <ComboDetailPage key={slug} />;
}

export default ComboDetailRoute;
