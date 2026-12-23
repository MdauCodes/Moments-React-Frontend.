import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Search, X } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  fetchAddressSuggestions,
  fetchAllCommonAreas,
  fetchCommonAreas,
  fetchPlaceDetails,
  type AddressSuggestion,
} from "@/services/tumaBodaMapsService";

export interface ResolvedAddress {
  description: string;
  placeId: string | null;
  latitude: number | null;
  longitude: number | null;
  county: string | null;
}

interface AddressAutocompleteInputProps {
  value: string;
  onChange: (text: string) => void;
  onSelect: (address: ResolvedAddress) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  /** Cycles the placeholder through example area names (typewriter effect) to nudge the customer
   *  to type — replaces the static `placeholder` while the field is empty. */
  animatedPlaceholder?: boolean;
  /** Shows curated, well-known-area chips below the field so common destinations don't require typing. */
  showQuickPicks?: boolean;
}

const DEBOUNCE_MS = 300;

const PLACEHOLDER_EXAMPLES = ["Westlands", "Thika Town", "Kilimani", "Ruiru Town", "Karen"];
const TYPE_MS = 80;
const DELETE_MS = 40;
const HOLD_MS = 1100;

function useTypewriterPlaceholder(enabled: boolean, base: string): string {
  const [text, setText] = useState(base);

  useEffect(() => {
    if (!enabled) {
      setText(base);
      return;
    }
    let wordIndex = 0;
    let charIndex = 0;
    let phase: "typing" | "holding" | "deleting" = "typing";
    let timer: ReturnType<typeof setTimeout>;

    function tick() {
      const word = PLACEHOLDER_EXAMPLES[wordIndex];
      if (phase === "typing") {
        charIndex++;
        setText(`e.g. ${word.slice(0, charIndex)}`);
        if (charIndex === word.length) {
          phase = "holding";
          timer = setTimeout(tick, HOLD_MS);
          return;
        }
        timer = setTimeout(tick, TYPE_MS);
        return;
      }
      if (phase === "holding") {
        phase = "deleting";
        timer = setTimeout(tick, DELETE_MS);
        return;
      }
      // deleting
      charIndex--;
      setText(`e.g. ${word.slice(0, charIndex)}`);
      if (charIndex === 0) {
        wordIndex = (wordIndex + 1) % PLACEHOLDER_EXAMPLES.length;
        phase = "typing";
      }
      timer = setTimeout(tick, DELETE_MS);
    }

    timer = setTimeout(tick, TYPE_MS);
    return () => clearTimeout(timer);
  }, [enabled, base]);

  return text;
}

/**
 * Ward/estate-level address input backed by TumaBoda's Google Places proxy
 * (/api/v1/public/tumaboda/maps/*) — precise pin-drop for real-time-quoted delivery, finer than
 * the county-level CountySelect. Standalone for now; checkout wiring is a separate pass.
 */
export function AddressAutocompleteInput({
  value,
  onChange,
  onSelect,
  placeholder = "Start typing your delivery address…",
  className,
  id,
  animatedPlaceholder = false,
  showQuickPicks = false,
}: AddressAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [quickPicks, setQuickPicks] = useState<AddressSuggestion[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [allAreas, setAllAreas] = useState<AddressSuggestion[] | null>(null);
  const [allAreasLoading, setAllAreasLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const picked = useRef("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [active, setActive] = useState(-1);
  const [empty, setEmpty] = useState(false);
  const animatedText = useTypewriterPlaceholder(animatedPlaceholder && !value, placeholder);

  useEffect(() => {
    if (!showQuickPicks) return;
    void fetchCommonAreas().then(setQuickPicks);
  }, [showQuickPicks]);

  // Fetched lazily — only once "More options" is actually opened, not alongside the small
  // curated quick-pick set every checkout visit needs.
  function handleToggleMore() {
    const next = !moreOpen;
    setMoreOpen(next);
    if (next && allAreas === null) {
      setAllAreasLoading(true);
      void fetchAllCommonAreas()
        .then(setAllAreas)
        .finally(() => setAllAreasLoading(false));
    }
  }

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const seq = ++requestSeq.current;
    setActive(-1);
    setEmpty(false);
    setSuggestions([]);
    setOpen(false);
    setLoading(false);
    if (!value.trim() || value === picked.current) return;
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      const results = await fetchAddressSuggestions(value).catch(() => []);
      if (seq !== requestSeq.current) return;
      setSuggestions(results);
      setLoading(false);
      setOpen(results.length > 0);
      setEmpty(!results.length && value.trim().length >= 3);
    }, DEBOUNCE_MS);
    return () => {
      requestSeq.current++;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value]);

  function edit(text: string) {
    picked.current = "";
    setResolving(false);
    onChange(text);
  }

  async function handlePick(suggestion: AddressSuggestion) {
    picked.current = suggestion.description;
    setOpen(false);
    onChange(suggestion.description);

    // Fallback (seeded-area) suggestions already carry their own coordinates — no placeId to
    // resolve, and no real Google place to look up.
    if (suggestion.latitude != null && suggestion.longitude != null) {
      onSelect({
        description: suggestion.description,
        placeId: suggestion.placeId,
        latitude: suggestion.latitude,
        longitude: suggestion.longitude,
        county: suggestion.county,
      });
      return;
    }

    setResolving(true);
    const details = suggestion.placeId ? await fetchPlaceDetails(suggestion.placeId) : null;
    if (!mounted.current) return;
    setResolving(false);
    onSelect({
      description: suggestion.description,
      placeId: suggestion.placeId,
      latitude: details?.latitude ?? null,
      longitude: details?.longitude ?? null,
      county: details?.county ?? null,
    });
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          autoComplete="off"
          enterKeyHint="search"
          value={value}
          disabled={resolving}
          placeholder={animatedPlaceholder ? animatedText : placeholder}
          onChange={(e) => edit(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter") {
              e.preventDefault();
              if (open && suggestions[active]) void handlePick(suggestions[active]);
              else if (suggestions.length) { setOpen(true); setActive(0); }
            }
            if (suggestions.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              setOpen(true);
              const next = Math.max(0, Math.min(suggestions.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
              setActive(next);
              containerRef.current?.querySelectorAll("li")[next]?.scrollIntoView?.({ block: "nearest" });
            }
          }}
          className={cn("w-full rounded-lg border-2 border-primary/50 bg-background py-3 pl-10 pr-11 text-base focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20", className)}
        />
        {value && !resolving && (
          <button type="button" aria-label="Clear location" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center"
            onClick={() => { edit(""); inputRef.current?.focus(); }}>
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div role="status" className="text-sm text-muted-foreground">
        {(loading || resolving) && <p className="mt-2 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{resolving ? "Checking location…" : "Searching…"}</p>}
        {empty && <p className="mt-2">No places found. Try a nearby school, mall or town.</p>}
        {open && <p className="mt-2">Choose your delivery location below</p>}
      </div>
      {open && suggestions.length > 0 && (
        <ul className="mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-popover shadow-sm">
          {!loading &&
            suggestions.map((s, index) => (
              <li key={s.placeId ?? s.description}>
                <button
                  type="button"
                  onClick={() => handlePick(s)}
                  className={cn("block min-h-12 w-full border-b px-4 py-3 text-left text-sm hover:bg-muted focus:bg-muted", index === active && "bg-muted")}
                >
                  {s.description}
                </button>
              </li>
            ))}
        </ul>
      )}
      {showQuickPicks && !value.trim() && quickPicks.length > 0 && (
        <div className="mt-2">
          <p className="mb-1.5 text-xs text-muted-foreground">Or pick a common area:</p>
          <div className="flex flex-wrap gap-1.5">
          {quickPicks.map((qp) => (
            <button
              key={qp.description}
              type="button"
              onClick={() => handlePick(qp)}
              className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-muted"
            >
              {qp.description.split(",")[0]}
            </button>
          ))}
          </div>
          <button
            type="button"
            onClick={handleToggleMore}
            className="mt-2 flex items-center gap-1 text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            More options
            {moreOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
          {moreOpen && (
            <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-border bg-background/60 p-2">
              {allAreasLoading ? (
                <p className="flex items-center gap-1.5 px-2 py-1 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" /> Loading more areas…
                </p>
              ) : (
                Object.entries(
                  (allAreas ?? []).reduce<Record<string, AddressSuggestion[]>>((byCounty, a) => {
                    const county = a.county ?? "Other";
                    (byCounty[county] ??= []).push(a);
                    return byCounty;
                  }, {}),
                ).map(([county, areas]) => (
                  <div key={county} className="mb-2 last:mb-0">
                    <p className="px-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{county}</p>
                    <div className="flex flex-wrap gap-1.5 px-2 py-1">
                      {areas.map((a) => (
                        <button
                          key={a.description}
                          type="button"
                          onClick={() => handlePick(a)}
                          className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-muted"
                        >
                          {a.description.split(",")[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
