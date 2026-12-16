import { ComboLinesSkeleton } from "@/components/combos/ComboSkeletons";
import { ksh } from "@/lib/comboSaving";
import { useEffect, useMemo, useRef, useState } from "react";
import { sizedImage } from "@/lib/cloudinaryImage";
import { Link, useNavigate } from "react-router-dom";
import { Plus, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { ComboWhatsAppButton, FreeDeliveryNote } from "@/components/combos/ComboExtras";
import { LoadingImg } from "@/components/combos/LoadingImg";
import { ComboSheet } from "@/components/combos/ComboSheet";
import { ShopProductPicker, productPicture } from "@/components/combos/ShopProductPicker";
import type { Product } from "@/data/products";
import { ComboFab, FabMain, FabSmall, useOnScreen } from "@/components/combos/ComboFab";
import { ComboProductsTable, type ProductRow, type SwapPicked } from "@/components/combos/ComboProductsTable";
import { lowestQuantity } from "@/lib/comboSwapRules";
import { useCart } from "@/contexts/CartContext";
import { comboApi } from "@/services/comboApi";
import { isRefusal,
  addMoreText, addableChoices, amountText, packOfText, choicesOf, fmtPercent, lineKey, mergeLines, quickAddChips, toLineInputs,
  type ComboChoice, type ComboDetail, type ComboPriceResponse, type EditLine, type ItemChoice,
} from "@/lib/combos";

function Photo({ url, name }: { url: string | null; name: string }) {
  return url ? (
    <LoadingImg {...sizedImage(url, "48px", 160)} alt="" loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-xl bg-white object-cover" />
  ) : (
    <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#e8e4da] font-display text-lg text-[#6b6a60]">{(name.trim()[0] ?? "?").toUpperCase()}</span>
  );
}

function lineFromChoice(c: ComboChoice & { comboItemId: string }, quantity: number): EditLine {
  return { comboItemId: c.comboItemId, productId: c.productId, packQuantity: c.packQuantity ?? 1, quantity, name: c.name, packName: null, unitPrice: c.unitPrice, imageUrl: c.pictureUrl, unit: c.unit ?? null };
}

/** The bar: fills with the combo's value, a marker sits at the lowest value. Green at or above, amber below. */
export function ValueBar({ value, lowest, ok }: { value: number; lowest: number; ok: boolean }) {
  const scale = Math.max(value, lowest) * 1.12 || 1;
  const fill = Math.min(100, (value / scale) * 100);
  const mark = Math.min(100, (lowest / scale) * 100);
  return (
    <div className="relative mt-2 pb-6" data-testid="value-bar" data-state={ok ? "ok" : "below"}>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-black/10">
        <div className={`h-full rounded-full ${ok ? "bg-emerald-600" : "bg-amber-500"}`} style={{ width: `${fill}%` }} />
      </div>
      <div className="absolute top-[-3px] h-4 w-0.5 bg-[#174d33]" style={{ left: `${mark}%` }} aria-hidden="true" />
      <span className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-[11px] text-muted-foreground" style={{ left: `${Math.min(88, Math.max(12, mark))}%` }}>{ksh(lowest)}</span>
    </div>
  );
}

/** The combo page's middle part for a combo customers may change (lowest value rules). */
const PRICE_ERROR = "We could not work out the price. Please try again.";
const STOCK_FALLBACK = "Some products are not in stock in these amounts. Lower an amount or pick another product.";

export function EditableCombo({ detail, slug, cartId }: { detail: ComboDetail; slug: string; cartId: string | null }) {
  const cart = useCart();
  const navigate = useNavigate();
  const combos = cart.combos ?? [];
  const group = cartId ? combos.find((g) => g.id === cartId && g.slug === slug) ?? null : null;
  // The store's cart arrives after the local copy: until it has (cartLoading clears too early), the cart's combo may just be late.
  const waiting = !!cartId && !group && (cart.cartLoading === true || cart.storeCartSynced === false);
  const missingGroup = !!cartId && !group && !waiting;
  const c = detail.combo;
  const lowest = c.lowestValue ?? 0;
  // The floating buttons step aside while the summary's own Add to cart button is on screen.
  const { ref: summaryButtonRef, onScreen: summaryButtonOnScreen } = useOnScreen<HTMLDivElement>();
  const { ref: summaryCardRef, onScreen: summaryCardOnScreen } = useOnScreen<HTMLDivElement>();

  const allChoices = useMemo(() => detail.items.flatMap((i) => (i.choices ?? []).map((ch) => ({ ...ch, comboItemId: i.comboItemId }))), [detail]);
  const choices = useMemo(() => choicesOf(detail.items), [detail]);
  const start = useMemo<EditLine[]>(() => detail.items.map((i) => ({
    comboItemId: i.comboItemId, productId: i.productId, packQuantity: i.packQuantity ?? 1, quantity: i.quantity,
    name: i.productName, packName: i.packName, unitPrice: i.unitPrice ?? null, imageUrl: i.imageUrl, unit: i.unit ?? null,
  })), [detail]);
  const startQty = useMemo(() => new Map(start.map((l) => [lineKey(l), l.quantity])), [start]);

  const [lines, setLines] = useState<EditLine[] | null>(null);
  const [lastRemoved, setLastRemoved] = useState<{ line: EditLine; index: number } | null>(null);
  const [removedKeys, setRemovedKeys] = useState<Set<string>>(new Set());
  const [answer, setAnswer] = useState<ComboPriceResponse | null>(null);
  const result = answer?.result ?? null;
  const [pending, setPending] = useState(true);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [priceRefused, setPriceRefused] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const [retry, setRetry] = useState(0);

  // First set of lines: the cart's own (?cart=) when editing one already in the cart, else the combo's starting products.
  useEffect(() => {
    if (lines !== null || waiting || missingGroup) return;
    if (group) {
      setLines(group.lines.map((l) => {
        const pack = l.packQuantity ?? 1;
        const ch = allChoices.find((x) => x.productId === l.productId && (x.packQuantity ?? 1) === pack && x.comboItemId === l.comboItemId)
          ?? allChoices.find((x) => x.productId === l.productId && (x.packQuantity ?? 1) === pack);
        return {
          comboItemId: l.comboItemId ?? ch?.comboItemId ?? "", productId: l.productId, packQuantity: pack, quantity: l.quantity,
          name: ch?.name ?? l.productName, packName: null, unitPrice: ch?.unitPrice ?? l.unitPrice ?? null, imageUrl: ch?.pictureUrl ?? (l.primaryImageUrl || null), unit: ch?.unit ?? l.unit ?? null,
        };
      }));
    } else {
      setLines(start);
    }
  }, [lines, waiting, missingGroup, group, allChoices, start]);

  const sig = lines ? JSON.stringify(toLineInputs(lines)) : null;
  useEffect(() => {
    if (!lines || sig == null) return;
    if (lines.length === 0) { setAnswer(null); setPending(false); setPriceError(null); return; }
    let cancelled = false;
    setPending(true);
    const t = window.setTimeout(() => {
      comboApi.price(slug, toLineInputs(lines)).then((a) => {
        if (cancelled) return;
        setAnswer(a); setPriceError(null); setPending(false);
      }).catch((e) => {
        if (cancelled) return;
        // A refusal (4xx) says what to change, for example not enough stock; trying the same again would not help.
        const refused = isRefusal(e);
        setAnswer(null); setPriceError(refused ? e.message : PRICE_ERROR); setPriceRefused(refused); setPending(false);
      });
    }, 300);
    return () => { cancelled = true; window.clearTimeout(t); };
    // sig stands for the lines
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, slug, retry]);

  // Once the lines or amounts change (or this is another combo), "added" no longer holds: the button is Add to cart again.
  useEffect(() => { setAdded(false); }, [sig, slug]);

  if (missingGroup && !lines) {
    return (
      <p className="py-10 text-sm" role="alert" data-testid="cart-group-missing">
        That combo is not in your cart any more. <Link to={`/combos/${slug}`} className="font-semibold text-accent underline">Start again from this combo</Link>
      </p>
    );
  }
  if (!lines) return <ComboLinesSkeleton words="Loading your combo…" />;

  // The answer's own lines (top level), in the order of the lines sent; matched by key, else by place.
  const moreAllowedFor = (l: EditLine, i: number): boolean => {
    const al = answer?.lines ?? [];
    const rl = al.find((x) => lineKey(x) === lineKey(l)) ?? (al.length === lines.length ? al[i] : undefined);
    return rl?.moreAllowed !== false;
  };
  const totalFor = (l: EditLine): number | null => {
    const rl = result?.lines.find((x) => lineKey(x) === lineKey(l) && x.quantity === l.quantity);
    return rl ? rl.lineTotal : l.unitPrice != null ? l.unitPrice * l.quantity : null;
  };

  const value0 = result?.normalTotal ?? c.startingNormalTotal ?? 0;
  const rows: ProductRow[] = lines.map((l, i) => {
    const was = startQty.get(lineKey(l));
    const rl = result?.lines.find((x) => lineKey(x) === lineKey(l) && x.quantity === l.quantity);
    const item = detail.items.find((it) => it.comboItemId === l.comboItemId);
    return {
      key: lineKey(l), comboItemId: l.comboItemId, productId: l.productId, packQuantity: l.packQuantity, name: l.name,
      packName: l.packName ?? null, imageUrl: l.imageUrl, unitPrice: l.unitPrice, unit: l.unit ?? null,
      quantity: l.quantity, lineTotal: totalFor(l), saving: rl ? rl.share : null, percent: null,
      lowest: lowestQuantity({ editable: true, minQuantity: 1, quantity: l.quantity, unitPrice: l.unitPrice, value: value0, lowestValue: lowest }),
      moreAllowed: moreAllowedFor(l, i),
      note: was != null && was !== l.quantity ? `${l.quantity > was ? "Up" : "Down"} from ${was}` : null,
      original: item ? { productId: item.productId, packQuantity: item.packQuantity ?? 1, name: item.productName, unitPrice: item.unitPrice ?? null, imageUrl: item.imageUrl, packName: item.packName, unit: item.unit ?? null } : null,
    };
  });
  const swapTo = (i: number, to: SwapPicked) => {
    setLines((p) => mergeLines((p ?? []).map((l, n) => (n === i ? {
      ...l, productId: to.productId, packQuantity: to.packQuantity, quantity: to.quantity, name: to.name, packName: to.packName,
      unitPrice: to.unitPrice, imageUrl: to.imageUrl, unit: to.unit ?? null,
    } : l))));
    setLastRemoved(null);
  };

  const setQty = (i: number, q: number) => { setLines((p) => (p ?? []).map((l, n) => (n === i ? { ...l, quantity: q } : l))); setLastRemoved(null); };
  const remove = (i: number) => {
    const line = lines[i];
    setLines(lines.filter((_, n) => n !== i));
    setLastRemoved({ line, index: i });
    setRemovedKeys((s) => new Set(s).add(lineKey(line)));
  };
  const undo = () => {
    if (!lastRemoved) return;
    const { line, index } = lastRemoved;
    setLines((p) => { const a = [...(p ?? [])]; a.splice(Math.min(index, a.length), 0, line); return mergeLines(a); });
    setLastRemoved(null);
  };
  const addChoice = (ch: ItemChoice, quantity: number) => {
    setLines((p) => mergeLines([...(p ?? []), lineFromChoice(ch, quantity)]));
    setLastRemoved(null);
  };
  // any shop product (owner, 12 Dec 2026): a line with no combo item; the store checks it and the profit floor
  const addShopProduct = (p: Product) => {
    setLines((prev) => mergeLines([...(prev ?? []), {
      comboItemId: "", productId: p.id, packQuantity: 1, quantity: 1, name: p.name, packName: null,
      unitPrice: p.basePrice ?? null, imageUrl: productPicture(p), unit: p.risellerUomName ?? null,
    }]));
    setLastRemoved(null);
    toast.success(`${p.name} added to your combo`);
  };

  const belowLowest = answer?.belowLowest === true;
  // No price to show (it failed, or nothing is left): no money amounts at all, never the starting price.
  const noMoney = !!priceError || lines.length === 0;
  const value = result?.normalTotal ?? c.startingNormalTotal ?? 0;
  const gap = answer?.amountToAdd ?? 0;
  const distinct = new Set(lines.map((l) => l.productId)).size;
  const tooFew = distinct < 2;
  const canBuy = !!result && (answer?.canBuy ?? result.sellable) && !belowLowest && !tooFew;
  const disabled = !canBuy || pending || busy;
  // Greyed for stock (not for the lowest value or too few products): say why in the store's words.
  const stockStuck = !!result && !pending && !belowLowest && !tooFew && !priceError && (answer?.canBuy === false || (answer?.canBuy == null && !result.sellable));
  const addable = addableChoices(choices, lines);
  const chips = belowLowest ? quickAddChips(addable, removedKeys, gap) : [];
  const verb = cartId && group ? "Save changes" : "Add to cart";
  const pct = c.percent ?? 0;

  async function submit() {
    if (!lines || disabled) return;
    setBusy(true);
    const inputs = toLineInputs(lines);
    const out = cartId && group ? await cart.replaceComboLines(group.id, inputs) : await cart.addCombo(slug, inputs, { sendLines: true });
    setBusy(false);
    if (out.ok) {
      if (cartId && group) { toast.success("Your changes are saved."); navigate("/cart"); }
      else { setAdded(true); toast.success(`${c.name} is in your cart.`); }
    } else toast.error(out.message ?? "Could not add this combo.");
  }

  const message = priceError ? priceError
    : tooFew ? "A combo needs at least 2 different products."
    : belowLowest ? addMoreText(gap)
    : stockStuck ? (answer?.reason?.trim() || STOCK_FALLBACK) : null;

  const addButton = (testId: string, extra: string) => (
    <button type="button" data-testid={testId} disabled={disabled} onClick={() => void submit()}
      className={`inline-flex items-center justify-center rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 ${extra}`}>
      {busy ? "Working…" : verb}
    </button>
  );

  return (
    <div className="pb-44 lg:pb-24" data-testid="editable-combo">
      <h2 className="font-display text-lg">Your combo <span className="text-sm font-normal text-muted-foreground">(change anything you like)</span></h2>
      <p className="text-sm text-muted-foreground">Use the plus and minus buttons, remove a product, or add another from this combo's list.</p>

      {!noMoney && <div className={`mt-3 rounded-2xl border-2 p-4 ${belowLowest || tooFew ? "border-amber-400 bg-amber-50" : "border-emerald-600/40 bg-emerald-50"}`} data-testid="value-panel" aria-live="polite">
        <p className="text-sm">Combo value <span className="font-bold">{ksh(value)}</span> <span className="text-muted-foreground">/ lowest {ksh(lowest)}</span></p>
        <ValueBar value={value} lowest={lowest} ok={!belowLowest} />
        {belowLowest ? (
          <p className="text-sm font-semibold text-amber-900" data-testid="value-message">{addMoreText(gap)}</p>
        ) : (
          <p className="flex justify-between gap-3 text-sm" data-testid="value-ok">
            <span className="font-medium text-emerald-800">Above the lowest value</span>
            {result && result.saving > 0 && <span className="font-bold text-[#9b3a22]">You save {ksh(result.saving)}</span>}
          </p>
        )}
      </div>}

      {lastRemoved && (
        <p className="mt-3 flex items-center justify-between rounded-xl bg-black/5 px-3 py-2 text-sm" data-testid="removed-note" role="status">
          <span>{lastRemoved.line.name} removed.</span>
          <button type="button" onClick={undo} className="font-semibold text-accent underline">Undo</button>
        </p>
      )}

      <div className="mt-3" data-testid="edit-lines">
        <ComboProductsTable slug={slug} rows={rows} disabled={busy} onQuantity={setQty} onSwap={swapTo} onRemove={remove} />
        {lines.length === 0 && <p className="mt-2 rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">Nothing left in your combo. Add a product to start again.</p>}
      </div>

      {chips.length > 0 && (
        <div className="mt-4" data-testid="quick-add">
          <p className="text-xs font-semibold text-muted-foreground">Quick add</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {chips.map((k) => (
              <button key={lineKey(k.choice)} type="button" onClick={() => addChoice(k.choice, k.quantity)}
                className="rounded-full border border-emerald-700/40 bg-white px-3.5 py-1.5 text-sm font-medium text-emerald-900 hover:bg-emerald-50">{k.text}</button>
            ))}
          </div>
        </div>
      )}

      <button type="button" onClick={() => setSheet(true)} className="mt-4 w-full rounded-2xl border-2 border-dashed border-border bg-transparent px-4 py-3 text-sm font-semibold hover:bg-secondary/50">
        + Add a product
      </button>

      <div ref={summaryCardRef} className="mt-5 rounded-2xl border border-forest/20 bg-card p-5 lg:sticky lg:top-24" data-testid="edit-summary">
        {!noMoney && <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Combo value</dt><dd>{ksh(value)}</dd></div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Combo discount {fmtPercent(pct)}</dt>
            <dd className={belowLowest ? "text-amber-800" : "text-[#9b3a22]"}>{belowLowest ? `waits for ${ksh(lowest)}` : `minus ${ksh(result?.discount ?? 0)}`}</dd>
          </div>
          <div className="flex justify-between border-t border-border pt-2 font-display text-lg" data-testid="edit-total"><dt>Total</dt><dd>{ksh(result?.totalToPay ?? value)}</dd></div>
        </dl>}
        {!belowLowest && !noMoney && <FreeDeliveryNote price={result?.totalToPay ?? value} />}
        {belowLowest && <p className="mt-2 text-xs text-muted-foreground">Add products to reach {ksh(lowest)} and the {fmtPercent(pct)} off comes back.</p>}
        {message && !belowLowest && <p role="alert" className="mt-3 text-sm font-semibold text-destructive" data-testid="edit-message">{message}</p>}
        {priceError && !priceRefused && <button type="button" onClick={() => setRetry((n) => n + 1)} className="mt-2 rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary" data-testid="price-retry">Try again</button>}
        <div ref={summaryButtonRef}>{addButton("add-to-cart", "mt-4 w-full")}</div>
        <ComboWhatsAppButton name={c.name} slug={slug} />
        {added && <Link to="/cart" className="mt-3 block text-center text-sm text-accent underline">View cart</Link>}
      </div>

      <ComboFab hide={summaryButtonOnScreen || sheet} hideOnLg={summaryCardOnScreen} testId="sticky-bar">
        <FabSmall icon={<Plus className="h-4 w-4" aria-hidden="true" />} onClick={() => setSheet(true)} testId="fab-add-product" tabbable={!summaryButtonOnScreen}>Add a product</FabSmall>
        {added && !(cartId && group) ? (
          <Link to="/cart" className="inline-flex min-h-[56px] items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground shadow-xl shadow-black/25" data-testid="fab-view-cart">
            <ShoppingCart className="h-5 w-5" aria-hidden="true" />View cart
          </Link>
        ) : (
          <FabMain icon={<ShoppingCart className="h-5 w-5" aria-hidden="true" />} onClick={() => void submit()} disabled={disabled}
            price={belowLowest || noMoney ? null : ksh(result?.totalToPay ?? value)} testId="add-to-cart-bar" tabbable={!summaryButtonOnScreen}>
            {busy ? "Working…" : verb}
          </FabMain>
        )}
      </ComboFab>

      {sheet && (
        <ComboSheet title="Add to your combo" subtitle="Pick from this combo's products, or search the whole shop." onClose={() => setSheet(false)}>
          {belowLowest && <p className="mb-3 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">Combo value {ksh(value)}. Add {ksh(gap)} or more.</p>}
          <div className="mb-4"><ShopProductPicker onAdd={addShopProduct} inCombo={new Set(lines.map((l) => l.productId))} /></div>

          {([["In this combo", addable.filter((a) => a.primary)], ["Replacements you can use", addable.filter((a) => !a.primary)]] as const).map(([title, list]) => list.length > 0 && (
            <div key={title} className="mb-4" data-testid={`sheet-${title === "In this combo" ? "inside" : "replacements"}`}>
              <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
              <ul className="mt-2 space-y-2">
                {list.map((a) => (
                  <li key={lineKey(a)} className="flex items-center gap-3 rounded-2xl bg-white p-2.5" data-testid="sheet-choice">
                    <Photo url={a.pictureUrl} name={a.name} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-tight">{a.name}{a.packQuantity > 1 ? ` x${a.packQuantity}` : ""}</p>
                      <p className="text-xs text-muted-foreground">{ksh(a.unitPrice)}</p>
                      {removedKeys.has(lineKey(a)) && <p className="text-xs font-semibold text-emerald-700">You removed this one</p>}
                    </div>
                    <button type="button" onClick={() => addChoice(a, a.primary ? a.startQuantity : 1)} aria-label={`Add ${a.name}`}
                      className="shrink-0 rounded-full border border-[#174d33] px-4 py-1.5 text-sm font-semibold text-[#174d33] hover:bg-[#e8f1ea]">Add</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <button type="button" onClick={() => setSheet(false)} className="mt-3 w-full rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Done, back to my combo</button>
        </ComboSheet>
      )}
    </div>
  );
}
