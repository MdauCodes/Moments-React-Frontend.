import { Link, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Search, X, ArrowRight, Clock, Sparkles, Mic, MicOff } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/services/api";
import { industries as allIndustries } from "@/data/products";
import type { Product } from "@/data/products";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { cloudinaryOptimized } from "@/lib/cloudinaryImage";
import { useEnquiry } from "@/contexts/EnquiryContext";
import { ComboSearchRow, useSearchMode } from "@/components/combos/ComboSearchRow";
import { useComboList } from "@/hooks/useComboList";
import { searchCombos, writeSearchMode, type ComboHit, type SearchMode } from "@/lib/comboSearch";

const RECENTS_KEY = "moments.recentSearches.v1";
const MAX_RECENTS = 6;

function readRecents(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

function writeRecents(list: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECENTS_KEY, JSON.stringify(list.slice(0, MAX_RECENTS)));
  } catch {
    /* noop */
  }
}

function pushRecent(term: string) {
  const t = term.trim();
  if (t.length < 2) return;
  const next = [t, ...readRecents().filter((r) => r.toLowerCase() !== t.toLowerCase())];
  writeRecents(next);
}

const SUGGESTED = ["Coffee cups", "Mailers", "Gift box", "SOS bag", "Labels"];

/** Products shown in "All" before the button to see them all, so the combos below stay in reach. */
const PRODUCTS_IN_ALL = 6;
const MODES: ReadonlyArray<{ id: SearchMode; label: string }> = [
  { id: "all", label: "All" },
  { id: "products", label: "Products only" },
  { id: "combos", label: "Combos only" },
];

type Row = { key: string; product: Product; hit?: never } | { key: string; hit: ComboHit; product?: never };

interface SearchCommandProps {
  open: boolean;
  onClose: () => void;
  initialQuery?: string;
}

export function SearchCommand(props: SearchCommandProps) {
  // Mounted on every page: nothing (the combo list included) is loaded until the search is opened.
  // Drawn on the page itself, not inside the sticky header: there the phone's bottom menu would cover the last results.
  return props.open ? createPortal(<SearchDialog {...props} />, document.body) : null;
}

function SearchDialog({ onClose, initialQuery = "" }: SearchCommandProps) {
  const { openEnquiry } = useEnquiry();
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery);
  const [answer, setAnswer] = useState<{ q: string; items: Product[] } | null>(null);
  const [recents, setRecents] = useState<string[]>(readRecents);
  const [highlight, setHighlight] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const mode = useSearchMode();
  const { cards, error: combosFailed } = useComboList();
  const { isSupported, isListening, start, stop } = useSpeechRecognition({
    onTranscript: (text) => setQuery(text),
    onError: (message) => toast.error(message),
  });

  useEffect(() => {
    setQuery(initialQuery);
    setDebounced(initialQuery);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [initialQuery]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query), 200);
    return () => clearTimeout(id);
  }, [query]);

  const term = debounced.trim();
  const showIdle = term.length < 2;

  useEffect(() => {
    if (term.length < 2) return;
    let cancelled = false;
    api.searchProducts(term, 12).then(
      (items) => { if (!cancelled) setAnswer({ q: term, items }); },
      () => { if (!cancelled) setAnswer({ q: term, items: [] }); },
    );
    return () => {
      cancelled = true;
    };
  }, [term]);

  const isLoading = !showIdle && answer?.q !== term;
  const combos = useMemo(() => (cards && term.length >= 2 ? searchCombos(cards, term) : null), [cards, term]);
  // Without the combo list (slow or failed) search works as it did before, whatever was chosen.
  const view: SearchMode = mode === "combos" && !combos ? "all" : mode;

  const products = showIdle || isLoading || view === "combos" ? [] : (answer?.items ?? []).slice(0, view === "all" ? PRODUCTS_IN_ALL : 12);
  const productRows: Row[] = products.map((p) => ({ key: `p:${p.id}`, product: p }));
  const comboRow = (hit: ComboHit): Row => ({ key: `c:${hit.card.id}`, hit });
  const inAll = view === "all" && !showIdle && !isLoading ? combos : null;
  const bestRows: Row[] = inAll?.best ? [comboRow(inAll.best)] : [];
  const otherRows: Row[] = view === "combos" && !showIdle && combos ? combos.all.map(comboRow) : (inAll?.others ?? []).map(comboRow);
  const rows: Row[] = [...bestRows, ...productRows, ...otherRows];
  const active = rows.find((r) => r.key === highlight) ?? rows[0];

  useEffect(() => {
    setHighlight(null);
  }, [term, view]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (!active) return;
      const at = rows.indexOf(active);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setHighlight(rows[(at + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length].key);
        requestAnimationFrame(() => listRef.current?.querySelector("[data-highlighted]")?.scrollIntoView?.({ block: "nearest" }));
      } else if (e.key === "Enter") {
        // a focused button or link does its own thing
        if (e.target instanceof Element && e.target.closest("button, a")) return;
        e.preventDefault();
        pushRecent(query);
        onClose();
        void navigate(active.product ? `/products/${active.product.slug}/` : `/combos/${active.hit.card.slug}`);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const noProducts = !showIdle && !isLoading && view !== "combos" && products.length === 0;
  const showEmpty = noProducts && rows.length === 0;

  const industryById = useMemo(() => Object.fromEntries(allIndustries.map((i) => [i.id, i])), []);

  const leave = () => {
    pushRecent(query);
    onClose();
  };
  const askButton = (
    <button
      type="button"
      onClick={() => {
        onClose();
        openEnquiry({ topic: "product", message: `Hi, do you have ${term}?` });
      }}
      className="mt-3 block min-h-11 w-full text-sm font-medium text-accent underline underline-offset-4"
    >
      Can&apos;t find it? Ask us about it
    </button>
  );
  const heading = (text: string) => (
    <h3 className="px-4 pb-1 pt-4 text-sm font-semibold text-muted-foreground md:px-5">{text}</h3>
  );
  // the focus goes back to the box, so the arrows and Enter work straight after
  const show = (next: SearchMode) => {
    writeSearchMode(next);
    inputRef.current?.focus();
  };
  const comboList = (list: Row[]) => (
    <ul className="divide-y divide-border">
      {list.map((r) =>
        r.hit ? (
          <li key={r.key}>
            <ComboSearchRow hit={r.hit} highlighted={r.key === active?.key} onClick={leave} onMouseMove={() => setHighlight(r.key)} />
          </li>
        ) : null,
      )}
    </ul>
  );


  return (
    <div
      className="fixed inset-0 z-[60] animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Search products and combos"
    >
      <button
        type="button"
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 bg-foreground/40 backdrop-blur-sm"
      />

      <div className="relative mx-auto flex h-full w-full max-w-2xl flex-col bg-background shadow-2xl md:mt-[8vh] md:h-auto md:max-h-[80vh] md:rounded-2xl md:border md:border-border">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3 md:px-5 md:py-4">
          <Search className="h-5 w-5 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products and combos"
            className="flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
            autoComplete="off"
            spellCheck={false}
          />
          {isSupported && (
            <button
              type="button"
              onClick={isListening ? stop : start}
              aria-label={isListening ? "Stop voice search" : "Search by voice"}
              aria-pressed={isListening}
              className={`grid h-11 w-11 place-items-center rounded-full transition-colors ${
                isListening
                  ? "animate-pulse bg-accent/15 text-accent"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              }`}
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!showIdle && (
          <div role="group" aria-label="What to show" className="flex flex-wrap gap-2 px-4 py-2 md:px-5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mode === m.id}
                onClick={() => show(m.id)}
                className={`min-h-11 whitespace-nowrap rounded-full border px-4 text-sm font-medium ${
                  mode === m.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:bg-secondary"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        <div ref={listRef} className="flex-1 overflow-y-auto">
          {!showIdle && mode === "combos" && !combos && (
            <p role="status" className="px-4 pt-3 text-sm text-muted-foreground md:px-5">
              {combosFailed ? "Combos could not be loaded. Showing products." : "Loading combos. Showing products for now."}
            </p>
          )}
          {showIdle && (
            <div className="px-4 py-5 md:px-5">
              {recents.length > 0 && (
                <section className="mb-5">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" /> Recent
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        writeRecents([]);
                        setRecents([]);
                      }}
                      className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {recents.map((r) => (
                      <li key={r}>
                        <button
                          type="button"
                          onClick={() => setQuery(r)}
                          className="rounded-full border border-border bg-background px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-secondary"
                        >
                          {r}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="mb-5">
                <p className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5" /> Suggested
                </p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTED.map((s) => (
                    <li key={s}>
                      <button
                        type="button"
                        onClick={() => setQuery(s)}
                        className="rounded-full bg-secondary px-3 py-1.5 text-sm text-foreground transition-colors hover:bg-secondary/70"
                      >
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Browse industries</p>
                <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {allIndustries.map((ind) => {
                    const Icon = ind.icon;
                    return (
                      <li key={ind.id}>
                        <Link
                          to={`/products?industry=${ind.slug}`}
                          onClick={onClose}
                          className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-sm text-foreground transition-all hover:-translate-y-0.5 hover:shadow-sm"
                        >
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden />
                          <span className="truncate">{ind.name}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>
          )}

          {isLoading && view !== "combos" && (
            <ul className="divide-y divide-border">
              {Array.from({ length: 5 }).map((_, i) => (
                <li key={i} className="flex items-center gap-4 px-4 py-3 md:px-5">
                  <div className="shimmer h-14 w-14 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="shimmer h-4 w-2/3 rounded" />
                    <div className="shimmer h-3 w-1/3 rounded" />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {showEmpty && (
            <div className="px-5 py-12 text-center">
              <p className="text-base text-foreground">No products match &lsquo;{term}&rsquo;</p>
              <p className="mt-2 text-sm text-muted-foreground">Try a different word or browse our catalogue.</p>
              <Link
                to="/products"
                onClick={onClose}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Browse all packaging <ArrowRight className="h-4 w-4" />
              </Link>
              {askButton}
            </div>
          )}

          {noProducts && !showEmpty && (
            <div className="px-5 pt-5 text-center">
              <p className="text-base text-foreground">No products match &lsquo;{term}&rsquo;</p>
              {askButton}
            </div>
          )}

          {view === "combos" && !showIdle && combos && combos.total === 0 && (
            <div className="px-5 py-12 text-center">
              <p className="text-base text-foreground">No combos match &lsquo;{term}&rsquo;</p>
              <button type="button" onClick={() => show("all")} className="mt-4 min-h-11 text-sm font-medium text-accent underline underline-offset-4">
                Show all results
              </button>
            </div>
          )}

          {bestRows.length > 0 && (
            <section>
              {heading("Best match")}
              {comboList(bestRows)}
            </section>
          )}

          {products.length > 0 && (
            <section>
              {view === "all" && heading("Products")}
              <ul className="divide-y divide-border">
                {products.map((p) => {
                const inds = (p.industryIds ?? [])
                  .map((id) => industryById[id])
                  .filter(Boolean)
                  .slice(0, 2);
                const key = `p:${p.id}`;
                const isHi = key === active?.key;
                return (
                  <li key={p.id}>
                    <Link
                      to={`/products/${p.slug}/`}
                      onClick={() => {
                        pushRecent(query);
                        void api.trackClick(p.id);
                        onClose();
                      }}
                      onMouseMove={() => setHighlight(key)}
                      data-highlighted={isHi || undefined}
                      className={`flex items-center gap-4 px-4 py-3 transition-colors md:px-5 ${
                        isHi ? "bg-secondary" : "hover:bg-secondary/60"
                      }`}
                    >
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-secondary">
                        {p.primaryImageUrl ? (
                          <img
                            src={cloudinaryOptimized(p.primaryImageUrl, 150)}
                            alt={p.name}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="h-full w-full bg-secondary" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-display text-[15px] text-foreground">{p.name}</p>
                          {p.isDiscount && (
                            <span className="shrink-0 rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                              -{p.discountPercent}%
                            </span>
                          )}
                          {p.isNewArrival && (
                            <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                              New
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {p.category} · MOQ {p.moq.toLocaleString()}
                          {inds.length > 0 ? ` · ${inds.map((i) => i.name).join(" · ")}` : ""}
                        </p>
                      </div>
                      <ArrowRight className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" />
                    </Link>
                  </li>
                );
                })}
              </ul>
              <div className="px-4 py-3 md:px-5">
                <Link
                  to={`/products?q=${encodeURIComponent(term)}`}
                  onClick={leave}
                  className="flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  See all products for &quot;{term}&quot;
                </Link>
              </div>
            </section>
          )}

          {otherRows.length > 0 && (
            <section>
              {view === "all" && heading(noProducts ? "Combos" : bestRows.length > 0 ? "Other combos" : "Also found in combos")}
              {comboList(otherRows)}
            </section>
          )}

          {inAll && inAll.total > bestRows.length + otherRows.length && (
            <button type="button" onClick={() => show("combos")} className="min-h-11 px-4 text-sm font-semibold text-accent hover:underline md:px-5">
              See all {inAll.total} combos
            </button>
          )}
        </div>

        <div className="hidden items-center justify-between border-t border-border px-5 py-2.5 text-[11px] text-muted-foreground md:flex">
          <span>
            <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5">↑↓</kbd> navigate ·{" "}
            <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5">↵</kbd> open ·{" "}
            <kbd className="rounded border border-border bg-secondary px-1.5 py-0.5">esc</kbd> close
          </span>
          <Link to="/products" onClick={onClose} className="hover:text-foreground">
            Browse full catalogue →
          </Link>
        </div>
      </div>
    </div>
  );
}
