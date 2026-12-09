import { useEffect, useId, useRef, useState } from "react";
import { HexColorPicker } from "react-colorful";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  BRAND_COLORS, autoTextColor, contrastWarning, parseHex, readRecentColors, rememberRecentColor,
} from "@/lib/comboLook";

interface EyeDropperLike { open: () => Promise<{ sRGBHex: string }> }
type EyeDropperCtor = new () => EyeDropperLike;

function eyeDropper(): EyeDropperCtor | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper) ?? null;
}

interface Props {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  /** Backgrounds the colour sits on: the contrast check reads against them, and Auto works out readable words from them. */
  against?: readonly string[];
  /** Big words (headline, price) need less contrast than small ones. */
  big?: boolean;
  /** Offer "Auto" (words only, never a background). */
  auto?: boolean;
}

const swatch = (hex: string, size = 22): React.CSSProperties => ({
  width: size, height: size, borderRadius: 6, background: hex, border: "1px solid rgba(0,0,0,.18)", cursor: "pointer", padding: 0, flex: "0 0 auto",
});

/**
 * One colour, any colour: a swatch that opens a saturation square and hue strip, a hex box that takes any value,
 * the screen eyedropper where the browser has one, our brand colours, the last 8 used, and Auto.
 */
export function ColorField({ label, value, onChange, against, big = false, auto = false }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(value);
  const [bad, setBad] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const atOpen = useRef(value);
  useEffect(() => { setTyped(value); setBad(false); }, [value]);

  const warning = against && against.length ? contrastWarning(value, against, big) : null;
  const Dropper = eyeDropper();

  function onOpenChange(next: boolean) {
    if (next) {
      atOpen.current = value;
      setRecent(readRecentColors());
    } else if (value !== atOpen.current) {
      setRecent(rememberRecentColor(value));
    }
    setOpen(next);
  }

  function take(hex: string | null) {
    if (!hex) return;
    onChange(hex);
  }

  return (
    <div style={{ display: "grid", gap: 3 }}>
      <Popover open={open} onOpenChange={onOpenChange}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <PopoverTrigger asChild>
            <button type="button" aria-label={`${label}: ${value}. Change colour`} style={{ ...swatch(value, 30), borderRadius: 8 }} />
          </PopoverTrigger>
          <div style={{ minWidth: 0, flex: 1 }}>
            <label htmlFor={id} style={{ display: "block", fontSize: 12, fontWeight: 600 }}>{label}</label>
            <input
              id={id}
              value={typed}
              spellCheck={false}
              aria-invalid={bad || undefined}
              onChange={(e) => {
                setTyped(e.target.value);
                const hex = parseHex(e.target.value);
                setBad(!hex);
                if (hex) onChange(hex);
              }}
              onBlur={() => { setTyped(value); setBad(false); }}
              className="admin-input"
              style={{ padding: "3px 7px", fontSize: 12, fontFamily: "ui-monospace, monospace", width: 108 }}
            />
          </div>
        </div>
        <PopoverContent align="start" collisionPadding={12} className="w-[260px] p-3" style={{ background: "var(--admin-surface, white)" }}>
          <div className="combo-colorful" style={{ display: "grid", gap: 10 }}>
            <HexColorPicker color={value} onChange={(h) => take(parseHex(h))} style={{ width: "100%", height: 160 }} />
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                aria-label={`${label} hex`}
                value={typed}
                spellCheck={false}
                onChange={(e) => {
                  setTyped(e.target.value);
                  const hex = parseHex(e.target.value);
                  setBad(!hex);
                  if (hex) onChange(hex);
                }}
                className="admin-input"
                style={{ padding: "5px 8px", fontSize: 12, fontFamily: "ui-monospace, monospace", flex: 1 }}
                placeholder="#1F6B45"
              />
              {Dropper && (
                <button type="button" className="admin-btn admin-btn-ghost" style={{ padding: "5px 8px" }} title="Pick a colour from anywhere on the screen"
                  onClick={() => { new Dropper().open().then((r) => take(parseHex(r.sRGBHex))).catch(() => {}); }}>
                  Eyedropper
                </button>
              )}
              {auto && against && against.length > 0 && (
                <button type="button" className="admin-btn admin-btn-ghost" style={{ padding: "5px 8px" }} title="Readable words for this background"
                  onClick={() => take(autoTextColor(against))}>
                  Auto
                </button>
              )}
            </div>
            {bad && <p style={{ fontSize: 11, color: "var(--admin-clay)" }}>Type a colour like #1F6B45 or rgb(31, 107, 69).</p>}
            <div>
              <p style={{ fontSize: 11, fontWeight: 600, marginBottom: 4 }}>Our colours</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {BRAND_COLORS.map((b) => (
                  <button key={b.hex} type="button" title={b.name} aria-label={`${b.name} ${b.hex}`} style={swatch(b.hex)} onClick={() => take(b.hex)} />
                ))}
              </div>
            </div>
            {recent.length > 0 && (
              <div>
                <p style={{ fontSize: 11, fontWeight: 600, marginBottom: 4 }}>Used lately</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                  {recent.map((h) => <button key={h} type="button" aria-label={`Used lately ${h}`} title={h} style={swatch(h)} onClick={() => take(h)} />)}
                </div>
              </div>
            )}
            {warning && <p role="status" style={{ fontSize: 11.5, color: "#9a3412" }}>{warning}</p>}
          </div>
        </PopoverContent>
      </Popover>
      {warning && <p role="status" data-testid="contrast-warning" style={{ fontSize: 11.5, color: "#9a3412", margin: 0 }}>{warning}</p>}
    </div>
  );
}
