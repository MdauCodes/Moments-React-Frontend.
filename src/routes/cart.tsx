import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";

import { ArrowRight, MessageCircle, Trash2, ShoppingBag } from "lucide-react";
import { SiteLayout } from "@/components/SiteLayout";
import { RewardDeliveryBanners, REWARD_BANNER_SPACER_CLASS } from "@/components/RewardDeliveryBanners";
import { QuickAddProductStrip } from "@/components/QuickAddProductStrip";
import { useCart, type CartItem, type ComboGroup } from "@/contexts/CartContext";
import { readPendingCheckout } from "@/lib/checkoutResume";
import { ComboSwapControl } from "@/components/combos/ComboSwapControl";
import { ComboPicture } from "@/components/combos/ComboPicture";
import { comboApi } from "@/services/comboApi";
import { swappedQuantity } from "@/lib/comboSwapRules";
import { cartPackName, rememberComboTotalSeen, swapLine, fmtPercent, kesPlain, leftOutText, lineKey, type ComboDetail, type LineInput } from "@/lib/combos";
import { WHATSAPP_NUMBER } from "@/data/products";
import { cloudinaryOptimized } from "@/lib/cloudinaryImage";
import { LidSuggestions } from "@/components/LidSuggestions";



function fmt(n: number) {
  return new Intl.NumberFormat("en-KE", { style: "currency", currency: "KES", maximumFractionDigits: 0 }).format(n);
}

/** Why checkout would refuse this line right now, or null when it's fine. */
function unavailableReason(it: CartItem): string | null {
  if (it.purchasable !== false) return null;
  if (it.stockStatus === "OUT_OF_STOCK" || it.stockStatus === "MADE_TO_ORDER" || !it.unitsInStock) {
    return "Out of stock now — please remove it to continue.";
  }
  return `Only ${it.unitsInStock.toLocaleString()} unit${it.unitsInStock === 1 ? "" : "s"} left — lower the quantity to continue.`;
}

/** Why a combo group cannot go to checkout now, or null. */
function comboBlockReason(g: ComboGroup): string | null {
  if (!g.available) {
    if (g.unavailableMessage) return g.unavailableMessage;
    if (g.unavailableReason === "PACK_NO_LONGER_SOLD") return "A pack in this combo is no longer sold. Please remove the combo.";
    return "This combo is no longer on offer. Please remove it.";
  }
  if (g.result && !g.result.sellable) return "A product in this combo is out of stock. Swap it to continue.";
  if (g.lines.some((l) => l.purchasable === false)) return "A product in this combo is out of stock. Swap it to continue.";
  return null;
}

function ComboGroupCard({ g }: { g: ComboGroup }) {
  const { replaceComboLines, removeCombo } = useCart();
  const [busy, setBusy] = useState(false);
  const reason = comboBlockReason(g);
  const r = g.result;
  // One line per slot, as the store sent them: comboItemId says which slot a line fills.
  const lines: LineInput[] = g.lines.map((l) => ({ comboItemId: l.comboItemId ?? null, productId: l.productId, packQuantity: l.packQuantity ?? 1, quantity: l.quantity }));
  const outIds = new Set(r?.unavailableProducts ?? []);

  // An editable combo (customers may change it): the combo's own answer tells us what it started with.
  const [info, setInfo] = useState<ComboDetail | null>(null);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => comboApi.detail(g.slug)).then((d) => { if (!cancelled && d?.combo?.editable) setInfo(d); }).catch(() => { /* a normal combo, or the store is slow: show it as before */ });
    return () => { cancelled = true; };
  }, [g.slug]);
  const startQty = new Map<string, number>();
  for (const it of info?.items ?? []) startQty.set(lineKey({ comboItemId: it.comboItemId, productId: it.productId, packQuantity: it.packQuantity ?? 1 }), it.quantity);
  const nowQty = new Map<string, number>();
  for (const l of g.lines) nowQty.set(lineKey({ comboItemId: l.comboItemId ?? "", productId: l.productId, packQuantity: l.packQuantity ?? 1 }), (nowQty.get(lineKey({ comboItemId: l.comboItemId ?? "", productId: l.productId, packQuantity: l.packQuantity ?? 1 })) ?? 0) + l.quantity);
  const edited = !!info && (startQty.size !== nowQty.size || [...nowQty].some(([k, q]) => startQty.get(k) !== q));

  async function swap(i: number, to: { productId: string; packQuantity: number | null }) {
    setBusy(true);
    // Keep the same amount in pieces: 2 cartons become 200 singles, not 2. The same pack size keeps its quantity.
    const cur = lines[i];
    let quantity = cur?.quantity;
    if (cur && (to.packQuantity ?? 1) !== (cur.packQuantity ?? 1)) {
      quantity = swappedQuantity({ quantity: cur.quantity, packQuantity: cur.packQuantity ?? 1 }, to.packQuantity);
    }
    const out = await replaceComboLines(g.id, swapLine(lines, i, { ...to, quantity }));
    setBusy(false);
    if (!out.ok) toast.error(out.message ?? "Could not swap that.");
  }
  async function remove() {
    setBusy(true);
    const out = await removeCombo(g.id);
    setBusy(false);
    if (!out.ok) toast.error(out.message ?? "Could not remove the combo.");
  }

  return (
    <li className="overflow-hidden rounded-2xl border border-border border-t-4 border-t-accent bg-card" data-testid="cart-combo">
      <div className="flex flex-col items-start gap-2 p-4 sm:flex-row sm:justify-between sm:gap-3 sm:p-5">
        <div className="flex gap-3">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-secondary" data-testid="cart-combo-picture">
            <ComboPicture card={{ pictureUrl: g.pictureUrl, name: g.name }} items={g.lines.map((l) => ({ name: l.productName, imageUrl: l.primaryImageUrl || null }))} />
          </div>
          <div>
            <p className="text-xs font-semibold text-accent">Combo</p>
            <h3 className="font-display text-base">{g.name}</h3>
            {edited && (
              <p className="mt-1 inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900" data-testid="cart-edited">
                Edited, still a combo, {fmtPercent(r?.percent ?? info?.combo.percent ?? 0)} off
              </p>
            )}
          </div>
        </div>
        <button type="button" disabled={busy} onClick={remove} aria-label={`Remove ${g.name}`}
          className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50">
          <Trash2 className="h-4 w-4" /> Remove combo
        </button>
      </div>
      {g.offerChanged && (
        <p className="mx-4 mb-2 rounded-lg bg-amber-100 px-3 py-2 text-xs font-semibold text-amber-900 sm:mx-5" role="status">
          The offer on this combo changed. Please check the new price below.
        </p>
      )}
      {reason && <p className="mx-4 mb-2 text-xs font-semibold text-destructive sm:mx-5">{reason}</p>}
      {leftOutText(g.leftOut) && <p className="mx-4 mb-2 text-xs text-amber-900 sm:mx-5" data-testid="cart-left-out">{leftOutText(g.leftOut)}</p>}
      <ul className="divide-y divide-border border-t border-border">
        {g.lines.map((l, i) => {
          const out = outIds.has(l.productId) || l.purchasable === false;
          return (
            <li key={l.id} className={`px-4 py-3 sm:px-5 ${out ? "bg-amber-50" : ""}`}>
              <div className="flex items-start justify-between gap-3 text-sm">
                <div>
                  <p className="font-medium">{l.productName}</p>
                  <p className="text-xs text-muted-foreground">
                    {l.collectionName ? `${cartPackName(l.collectionName, l.collectionQuantity ?? l.packQuantity, l.unit)} · ` : ""}Quantity {l.quantity}
                  </p>
                  {info && (() => {
                    const was = startQty.get(lineKey({ comboItemId: l.comboItemId ?? "", productId: l.productId, packQuantity: l.packQuantity ?? 1 }));
                    return was !== l.quantity ? <p className="text-xs font-semibold text-emerald-700" data-testid="cart-was">{was == null ? "Added by you" : `Was ${was}`}</p> : null;
                  })()}
                </div>
                <p>{fmt(l.lineTotal)}</p>
              </div>
              <ComboSwapControl
                slug={g.slug}
                comboItemId={l.comboItemId ?? ""}
                current={{ productId: l.productId, packQuantity: l.packQuantity ?? 1 }}
                highlight={out}
                disabled={busy}
                onPick={(to) => swap(i, to)}
              />
            </li>
          );
        })}
      </ul>
      {r && (
        <dl className="space-y-1 border-t border-border bg-secondary/40 p-4 text-sm sm:p-5">
          <div className="flex justify-between"><dt className="text-muted-foreground">Normal total</dt><dd className="line-through">{fmt(r.normalTotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">Offer</dt><dd>{fmtPercent(r.percent)} off</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">You save</dt><dd className="font-semibold text-accent">{fmt(r.saving)}</dd></div>
          <div className="flex justify-between font-display text-base"><dt>Combo total</dt><dd>{fmt(r.totalToPay)}</dd></div>
        </dl>
      )}
      {info && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:px-5">
          <div>
            <Link to={`/combos/${g.slug}?cart=${encodeURIComponent(g.id)}`} className="font-semibold text-accent underline" data-testid="cart-edit-combo">Edit combo</Link>
            {info.combo.lowestValue != null && <p className="mt-0.5 text-xs text-muted-foreground">Value stays at or above {kesPlain(info.combo.lowestValue)}.</p>}
          </div>
        </div>
      )}
    </li>
  );
}

function CartPage() {
  const { items, combos, comboTotal, updateQuantity, removeItem, cartTotal, cartLoading, refreshCart, storeCartSynced, cartSaving, storeCartFailed } = useCart();
  // Preserve multi-digit typing while the server confirms the previous keystroke.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!cartSaving) setDrafts({});
  }, [cartSaving]);
  const cartProductIds = new Set(items.map((i) => i.productId));
  // The combo total shown here is what checkout sends back as comboTotalShown (see readComboTotalSeen).
  useEffect(() => {
    if (!cartLoading) rememberComboTotalSeen(combos.length > 0 ? comboTotal : null);
  }, [cartLoading, combos.length, comboTotal]);
  const navigate = useNavigate();
  const blocked = items.filter((it) => unavailableReason(it) !== null).length + combos.filter((g) => comboBlockReason(g) !== null).length;

  // Stock and prices move every few minutes; show what's true now, not what was true when the
  // site first loaded.
  useEffect(() => {
    void refreshCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleWhatsApp() {
    const lines = items.map((it, i) =>
      `${i + 1}. ${it.productName} — Qty ${it.quantity}, Size ${it.size}, Material ${it.material}, Finish ${it.finish}`,
    ).join("\n");
    const comboLines = combos.map((g, j) => {
      const total = g.result?.totalToPay ?? g.lines.reduce((s, l) => s + l.lineTotal, 0);
      const inside = g.lines.map((l) => `   ${l.productName}, ${(l.packQuantity ?? 1) > 1 ? `${l.quantity} x pack of ${l.packQuantity}` : `Qty ${l.quantity}`}`).join("\n");
      return `${items.length + j + 1}. Combo ${g.name}, total to pay ${fmt(total)}\n${inside}`;
    });
    const all = [lines, ...comboLines].filter(Boolean).join("\n");
    const message = `Hi Moments Packaging, I'd like to enquire about a custom quote:\n\n${all}\n\nSubtotal: ${fmt(cartTotal)} (shipping calculated at checkout)\n\nCould you confirm pricing and lead time?`;
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, "_blank");
  }

  // Combos live only on the store: with nothing local yet, wait for its answer before saying the cart is empty.
  const nothingYet = items.length === 0 && combos.length === 0;
  if (cartLoading || (nothingYet && storeCartSynced === false)) {
    return (
      <SiteLayout>
        <section className="mx-auto max-w-7xl px-5 py-10 sm:py-14 lg:px-8">
          <div className="shimmer h-9 w-48 rounded-md" />
          <div className="shimmer mt-2 h-4 w-64 rounded-md" />
          <div className="mt-8 grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="shimmer h-28 w-full rounded-2xl" />
              ))}
            </div>
            <div className="shimmer h-72 w-full rounded-2xl lg:col-span-1" />
          </div>
        </section>
      </SiteLayout>
    );
  }

  if (storeCartFailed) {
    return (
      <SiteLayout>
        <section className="mx-auto max-w-3xl px-5 py-20 text-center lg:px-8 lg:py-28" data-testid="cart-load-failed">
          <h1 className="font-display text-3xl">We could not load your cart. Check your connection and try again.</h1>
          <button
            type="button"
            onClick={() => void refreshCart()}
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Try again
          </button>
        </section>
      </SiteLayout>
    );
  }

  // An order from this browser is waiting for payment: its lines are held with that order on the store, so changing the
  // cart here would start a second one. Checkout looks the order up and shows the right step (pay, wait, or edit).
  const pending = readPendingCheckout();
  if (pending) {
    return (
      <SiteLayout>
        <section className="mx-auto max-w-3xl px-5 py-20 text-center lg:px-8 lg:py-28" data-testid="cart-pending-order">
          <h1 className="font-display text-3xl">Your order is waiting for payment</h1>
          <p className="mt-3 text-muted-foreground">
            Order <span className="font-mono font-semibold text-foreground">{pending.orderRef}</span> was placed but not paid yet.
            Continue to pay for it, or to cancel it and change your cart.
          </p>
          <Link
            to="/checkout"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Continue to payment <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </SiteLayout>
    );
  }

  if (nothingYet) {
    return (
      <SiteLayout>
        <section className="mx-auto max-w-3xl px-5 py-20 text-center lg:px-8 lg:py-28">
          <ShoppingBag className="mx-auto h-12 w-12 text-muted-foreground" aria-hidden="true" />
          <h1 className="mt-6 font-display text-4xl">Your cart is empty</h1>
          <p className="mt-3 text-muted-foreground">
            Add packaging from the catalogue, then come back to check out.
          </p>
          <Link
            to="/products"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Browse catalogue <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </SiteLayout>
    );
  }

  return (
    <SiteLayout>
      <section className="mx-auto max-w-7xl bg-gradient-to-b from-cream/70 via-cream/25 to-transparent px-5 py-10 sm:py-14 lg:px-8">
        <h1 className="font-display text-3xl sm:text-4xl">Your cart</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {items.length + combos.length} item{items.length + combos.length !== 1 ? "s" : ""} · review and proceed to checkout.
        </p>

        <RewardDeliveryBanners />
        <div className={`mt-5 ${REWARD_BANNER_SPACER_CLASS}`} aria-hidden="true" />

        <div className="mt-8 grid gap-8 lg:grid-cols-3">
          {/* Items */}
          <div className="lg:col-span-2">
            {combos.length > 0 && (
              <ul className="mb-5 space-y-4" aria-label="Combos in your cart">
                {combos.map((g) => <ComboGroupCard key={g.id} g={g} />)}
              </ul>
            )}
            {items.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border border-t-4 border-t-kraft bg-card">
              {items.map((it) => (
                <li key={it.id} className="flex gap-4 p-4 sm:p-5">
                  <img
                    src={cloudinaryOptimized(it.primaryImageUrl, 200)}
                    alt={it.productName}
                    className="h-20 w-20 flex-shrink-0 rounded-lg object-cover sm:h-24 sm:w-24"
                  />
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display text-base text-foreground">{it.productName}</h3>
                        {it.collectionName && (
                          <p className="mt-0.5 text-xs font-semibold text-accent">
                            {it.collectionName}
                            {it.collectionQuantity ? ` of ${it.collectionQuantity} units` : ""}
                          </p>
                        )}
                        {(() => {
                          const descriptors = Array.from(
                            new Set(
                              [it.variantLabel, it.size, it.material, it.finish]
                                .filter((v): v is string => !!v && v.trim().length > 0)
                                .map((v) => v.trim()),
                            ),
                          );
                          if (descriptors.length === 0 && !it.sku) return null;
                          return (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {descriptors.join(" · ")}
                              {it.sku && (
                                <span className={descriptors.length ? "ml-2 text-foreground/40" : "text-foreground/40"}>
                                  SKU {it.sku}
                                </span>
                              )}
                            </p>
                          );
                        })()}
                        {unavailableReason(it) && (
                          <p className="mt-1 text-xs font-semibold text-destructive">{unavailableReason(it)}</p>
                        )}
                        {/* Clear price breakdown */}
                        <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                          <p>
                            <span className="text-foreground">{fmt(it.unitPrice)}</span> per unit
                            {it.collectionName && it.collectionQuantity ? (
                              <>
                                {" "}·{" "}
                                <span className="text-foreground">
                                  {fmt(it.unitPrice * it.collectionQuantity)}
                                </span>{" "}
                                per {it.collectionName.toLowerCase()}
                              </>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={cartSaving}
                        onClick={() => removeItem(it.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                        aria-label={`Remove ${it.productName}`}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          {it.collectionName ? `${it.collectionName}s` : "Qty"}
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={drafts[it.id] ?? it.quantity}
                            onChange={(e) => {
                              const text = e.target.value;
                              const v = Number(text);
                              if (!Number.isSafeInteger(v) || v < 1) return;
                              setDrafts((prev) => ({ ...prev, [it.id]: text }));
                              updateQuantity(it.id, v);
                            }}
                            className="w-24 rounded-md border border-border bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50"
                          />
                        </label>
                        {it.collectionName && it.collectionQuantity ? (
                          <p className="text-[11px] text-muted-foreground">
                            = {(it.totalUnits ?? it.quantity * it.collectionQuantity).toLocaleString()} units total
                          </p>
                        ) : (
                          <p className="text-[11px] text-muted-foreground">Minimum order: 1 unit</p>
                        )}
                      </div>
                      <LidSuggestions productName={it.productName} variant="inline" inCartProductIds={cartProductIds} />
                      <p className="font-display text-base">{fmt(it.lineTotal)}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            )}


            <Link to="/products" className="mt-4 inline-flex items-center gap-1 text-sm text-accent hover:underline">
              ← Continue shopping
            </Link>
          </div>

          {/* Summary */}
          <aside className="lg:col-span-1">
            <div className="sticky top-24 overflow-hidden rounded-2xl border border-forest/15 bg-card shadow-sm">
              <div className="bg-forest px-5 py-4 sm:px-6">
                <h2 className="font-display text-xl text-cream">Order summary</h2>
              </div>
              <div className="p-5 sm:p-6">
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{fmt(cartTotal)}</dd></div>
                  <p className="text-xs text-muted-foreground">
                    Shipping calculated at checkout based on your delivery zone.
                  </p>
                </dl>
                <button
                  type="button"
                  disabled={blocked > 0 || cartSaving || storeCartSynced === false}
                  onClick={() => navigate("/checkout")}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cartSaving ? "Updating cart…" : "Proceed to checkout"} <ArrowRight className="h-4 w-4" />
                </button>
                {blocked > 0 && (
                  <p className="mt-2 text-xs text-destructive">
                    {blocked === 1 ? "One item is" : `${blocked} items are`} no longer available as listed. Remove or
                    adjust {blocked === 1 ? "it" : "them"} above to continue.
                  </p>
                )}

                <div className="mt-5 rounded-xl border border-kraft/25 bg-kraft/[0.06] p-3">
                  <p className="text-xs text-muted-foreground">
                    Need a custom price or longer lead time? Send this list to us first:
                  </p>
                  <button
                    type="button"
                    onClick={handleWhatsApp}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full border border-kraft/30 bg-background px-4 py-2.5 text-xs font-medium text-foreground hover:bg-kraft/10"
                  >
                    <MessageCircle className="h-4 w-4" /> Enquire on WhatsApp first
                  </button>
                </div>

                <p className="mt-4 text-[11px] text-muted-foreground">
                  Pay securely with M-Pesa STK push.
                </p>
              </div>
            </div>
          </aside>
        </div>

        <div className="mt-10">
          <QuickAddProductStrip />
        </div>
      </section>
    </SiteLayout>
  );
}

export default CartPage;
