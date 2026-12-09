import { useEffect, type CSSProperties, type ReactNode } from "react";
import { AdvancedFold } from "@/components/admin/combos/AdvancedFold";
import { ColorField } from "@/components/admin/combos/ColorField";
import {
  FONTS, FONT_KEYS, GRADIENT_DIRS, GRADIENT_DIR_LABEL, PRESETS, PRESET_KEYS, PRESET_LABEL, SIZE_GROUPS, SIZE_GROUP_LABEL, SIZE_STEPS,
  backgroundCss, backgroundStops, clampFine, ensureFontSample, fontWeightFor, isCustom, presetLook,
  type ComboLook, type FontKey, type GradientDir, type HeadlineWeight, type LookAlign, type LookShade, type PresetKey, type SizeGroup, type SizeStep,
} from "@/lib/comboLook";

interface Props {
  look: ComboLook;
  onChange: (look: ComboLook) => void;
}

const section: CSSProperties = { display: "grid", gap: 8, paddingBottom: 14, borderBottom: "1px dashed var(--admin-border)" };
const h4: CSSProperties = { fontSize: 13, fontWeight: 700, margin: 0 };
const hint: CSSProperties = { fontSize: 11.5, color: "var(--admin-muted)", margin: 0 };
const ARROW: Record<GradientDir, string> = { right: "→", down: "↓", "down-right": "↘", "up-right": "↗" };

function Segmented<T extends string>({ label, value, options, onChange, render }: {
  label: string; value: T; options: readonly T[]; onChange: (v: T) => void; render?: (v: T) => ReactNode;
}) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "inline-flex", gap: 3, flexWrap: "wrap" }}>
      {options.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(o)}
          className={`admin-btn ${value === o ? "admin-btn-primary" : "admin-btn-ghost"}`} style={{ padding: "4px 10px", fontSize: 12, minHeight: 0 }}>
          {render ? render(o) : o}
        </button>
      ))}
    </div>
  );
}

function FontPills({ label, value, onChange }: { label: string; value: FontKey; onChange: (f: FontKey) => void }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))", gap: 5 }}>
      {FONT_KEYS.map((f) => (
        <button key={f} type="button" role="radio" aria-checked={value === f} onClick={() => onChange(f)}
          style={{
            textAlign: "left", padding: "6px 9px", borderRadius: 9, cursor: "pointer", font: "inherit",
            border: value === f ? "2px solid var(--admin-accent)" : "1px solid var(--admin-border)",
            background: value === f ? "color-mix(in oklab, var(--admin-accent) 9%, var(--admin-surface))" : "var(--admin-surface)",
          }}>
          <span style={{ display: "block", fontFamily: FONTS[f].family, fontWeight: fontWeightFor(f, 700), fontSize: 16, lineHeight: 1.1 }}>{FONTS[f].label}</span>
          <span style={{ display: "block", fontSize: 10.5, color: "var(--admin-muted)" }}>{FONTS[f].note}</span>
        </button>
      ))}
    </div>
  );
}

function PresetButton({ k, active, onPick }: { k: PresetKey; active: boolean; onPick: () => void }) {
  const p = PRESETS[k];
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onPick}
      style={{
        background: backgroundCss(p.colors), color: p.colors.headline, border: 0, borderRadius: 11, padding: "9px 8px", cursor: "pointer",
        textAlign: "left", outline: active ? "3px solid var(--admin-accent)" : "none", outlineOffset: 2, minHeight: 58,
        display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 4, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)",
      }}>
      <span style={{ fontFamily: FONTS[p.fonts.headline].family, fontWeight: fontWeightFor(p.fonts.headline, p.headlineWeight), fontSize: 15, lineHeight: 1, textTransform: p.headlineCaps ? "uppercase" : undefined }}>
        Aa
      </span>
      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: p.colors.body }}>{PRESET_LABEL[k]}</span>
        <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 99, background: p.colors.accent, flex: "0 0 auto" }} />
      </span>
    </button>
  );
}

/** Step 4, the banner's look: quick styles, fonts, sizes, colours, alignment and the phone's own look. */
export function LookPanel({ look, onChange }: Props) {
  // Each font button shows its own face: only the letters of its name are fetched.
  useEffect(() => { FONT_KEYS.forEach(ensureFontSample); }, []);

  const update = (fn: (l: ComboLook) => void) => {
    const next = JSON.parse(JSON.stringify(look)) as ComboLook;
    fn(next);
    onChange(next);
  };
  const custom = isCustom(look);
  const stops = backgroundStops(look.colors);
  const bgKind: "solid" | "two" | "three" = look.colors.bg3 ? "three" : look.colors.bg2 ? "two" : "solid";
  const oneWeight = FONTS[look.fonts.headline].weights.length === 1;

  return (
    <div style={{ display: "grid", gap: 14 }} data-testid="look-panel">
      <section style={section} aria-labelledby="look-styles">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <h4 id="look-styles" style={h4}>Quick styles</h4>
          {custom && (
            <span style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 12 }}>
              <span className="admin-badge admin-badge-muted" data-testid="look-custom">Custom</span>
              {look.preset && (
                <button type="button" className="admin-btn admin-btn-ghost" style={{ padding: "3px 8px", fontSize: 11.5, minHeight: 0 }}
                  onClick={() => onChange(presetLook(look.preset as PresetKey))}>
                  Back to preset
                </button>
              )}
            </span>
          )}
        </div>
        <p style={hint}>Picking one fills every setting below. Change anything after, it becomes your own.</p>
        <div role="radiogroup" aria-label="Quick styles" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(112px, 1fr))", gap: 7 }}>
          {PRESET_KEYS.map((k) => <PresetButton key={k} k={k} active={look.preset === k && !custom} onPick={() => onChange(presetLook(k))} />)}
        </div>
      </section>

      <section style={section} aria-labelledby="look-words">
        <h4 id="look-words" style={h4}>Words and picture</h4>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 600, minWidth: 74 }}>Alignment</span>
          <Segmented<LookAlign> label="Alignment" value={look.align} options={["left", "center"]} render={(a) => (a === "left" ? "Left" : "Centre")}
            onChange={(a) => update((l) => { l.align = a; })} />
        </div>
      </section>

      <AdvancedFold>
      <section style={section} aria-labelledby="look-fonts">
        <h4 id="look-fonts" style={h4}>Fonts</h4>
        <p style={{ ...hint, fontWeight: 600, color: "var(--admin-text)" }}>Headline</p>
        <FontPills label="Headline font" value={look.fonts.headline} onChange={(f) => update((l) => { l.fonts.headline = f; })} />
        <p style={{ ...hint, fontWeight: 600, color: "var(--admin-text)", marginTop: 4 }}>Other words</p>
        <FontPills label="Other words font" value={look.fonts.body} onChange={(f) => update((l) => { l.fonts.body = f; })} />
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginTop: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>Headline weight</span>
          <Segmented<HeadlineWeight> label="Headline weight" value={look.headlineWeight} options={["regular", "bold", "black"]}
            render={(w) => (w === "regular" ? "Regular" : w === "bold" ? "Bold" : "Black")}
            onChange={(w) => update((l) => { l.headlineWeight = w; })} />
          <label style={{ fontSize: 12, display: "inline-flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={look.headlineCaps} onChange={(e) => update((l) => { l.headlineCaps = e.target.checked; })} />
            ALL CAPS
          </label>
        </div>
        {oneWeight && <p style={hint}>{FONTS[look.fonts.headline].label} comes in one weight, so the weight does not change it.</p>}
      </section>

      <section style={section} aria-labelledby="look-sizes">
        <h4 id="look-sizes" style={h4}>Sizes</h4>
        <p style={hint}>The headline shrinks to fit its space, so a long one never runs over. It never gets too small to read.</p>
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "6px 12px", alignItems: "center" }}>
          {SIZE_GROUPS.map((g) => (
            <SizeRow key={g} group={g} value={look.sizes[g]} onChange={(s) => update((l) => { l.sizes[g] = s; })} />
          ))}
        </div>
        <details>
          <summary style={{ cursor: "pointer", fontSize: 12, fontWeight: 600 }}>More: fine sizes</summary>
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: "6px 10px", alignItems: "center", marginTop: 8 }}>
            {SIZE_GROUPS.map((g) => {
              const v = clampFine(look.fine?.[g]);
              return (
                <FineRow key={g} group={g} value={v} onChange={(n) => update((l) => {
                  const fine = { ...(l.fine ?? {}) };
                  if (n === 100) delete fine[g]; else fine[g] = n;
                  if (Object.keys(fine).length) l.fine = fine; else delete l.fine;
                })} />
              );
            })}
          </div>
        </details>
      </section>

      <section style={section} aria-labelledby="look-colours">
        <h4 id="look-colours" style={h4}>Colours</h4>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>Background</span>
          <Segmented<"solid" | "two" | "three"> label="Background kind" value={bgKind} options={["solid", "two", "three"]}
            render={(k) => (k === "solid" ? "One colour" : k === "two" ? "2 colour blend" : "3 colour blend")}
            onChange={(k) => update((l) => {
              if (k === "solid") { delete l.colors.bg2; delete l.colors.bg3; delete l.colors.gradientDir; return; }
              l.colors.bg2 = l.colors.bg2 ?? l.colors.bg;
              l.colors.gradientDir = l.colors.gradientDir ?? "down-right";
              if (k === "three") l.colors.bg3 = l.colors.bg3 ?? l.colors.bg2; else delete l.colors.bg3;
            })} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 10 }}>
          <ColorField label={bgKind === "solid" ? "Background" : "Background, first"} value={look.colors.bg} onChange={(h) => update((l) => { l.colors.bg = h; })} />
          {look.colors.bg2 && <ColorField label="Background, second" value={look.colors.bg2} onChange={(h) => update((l) => { l.colors.bg2 = h; })} />}
          {look.colors.bg3 && <ColorField label="Background, third" value={look.colors.bg3} onChange={(h) => update((l) => { l.colors.bg3 = h; })} />}
        </div>
        {bgKind !== "solid" && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Blend direction</span>
            <Segmented<GradientDir> label="Blend direction" value={look.colors.gradientDir ?? "down-right"} options={GRADIENT_DIRS}
              render={(d) => <span title={GRADIENT_DIR_LABEL[d]} aria-label={GRADIENT_DIR_LABEL[d]}>{ARROW[d]}</span>}
              onChange={(d) => update((l) => { l.colors.gradientDir = d; })} />
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 10 }}>
          <ColorField label="Headline" value={look.colors.headline} against={stops} big auto onChange={(h) => update((l) => { l.colors.headline = h; })} />
          <ColorField label="Other words" value={look.colors.body} against={stops} auto onChange={(h) => update((l) => { l.colors.body = h; })} />
          <ColorField label="Accent (badge and price)" value={look.colors.accent} against={stops} big onChange={(h) => update((l) => { l.colors.accent = h; })} />
          <ColorField label="Button" value={look.colors.button} onChange={(h) => update((l) => { l.colors.button = h; })} />
          <ColorField label="Button words" value={look.colors.buttonText} against={[look.colors.button]} auto onChange={(h) => update((l) => { l.colors.buttonText = h; })} />
        </div>
      </section>

      <section style={section} aria-labelledby="look-place">
        <h4 id="look-place" style={h4}>Shade</h4>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 600, minWidth: 74 }}>Shade</span>
          <Segmented<LookShade> label="Shade behind words" value={look.shade} options={["none", "light", "strong"]}
            render={(s) => (s === "none" ? "None" : s === "light" ? "Light" : "Strong")}
            onChange={(s) => update((l) => { l.shade = s; })} />
        </div>
        <p style={hint}>With a picture, the shade fades the foot of the picture into the background so the words sit on it softly.</p>
      </section>

      <section style={{ ...section, borderBottom: 0 }} aria-labelledby="look-phone">
        <h4 id="look-phone" style={h4}>Phone look</h4>
        <label style={{ fontSize: 12.5, display: "inline-flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={!look.phone} onChange={(e) => update((l) => {
            if (e.target.checked) delete l.phone; else l.phone = { headlineSize: l.sizes.headline, align: l.align };
          })} />
          Same on phone
        </label>
        {look.phone && (
          <div style={{ display: "grid", gap: 8, paddingLeft: 4 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, fontWeight: 600, minWidth: 120 }}>Headline on phones</span>
              <Segmented<SizeStep> label="Headline size on phones" value={look.phone.headlineSize ?? look.sizes.headline} options={SIZE_STEPS}
                onChange={(s) => update((l) => { l.phone = { ...(l.phone ?? {}), headlineSize: s }; })} />
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, fontWeight: 600, minWidth: 120 }}>Alignment on phones</span>
              <Segmented<LookAlign> label="Alignment on phones" value={look.phone.align ?? look.align} options={["left", "center"]}
                render={(a) => (a === "left" ? "Left" : "Centre")}
                onChange={(a) => update((l) => { l.phone = { ...(l.phone ?? {}), align: a }; })} />
            </div>
            <p style={hint}>Pick Phone above the preview to see it.</p>
          </div>
        )}
      </section>
      </AdvancedFold>
    </div>
  );
}

function SizeRow({ group, value, onChange }: { group: SizeGroup; value: SizeStep; onChange: (s: SizeStep) => void }) {
  return (
    <>
      <span style={{ fontSize: 12, fontWeight: 600 }}>{SIZE_GROUP_LABEL[group]}</span>
      <Segmented<SizeStep> label={`${SIZE_GROUP_LABEL[group]} size`} value={value} options={SIZE_STEPS} onChange={onChange} />
    </>
  );
}

function FineRow({ group, value, onChange }: { group: SizeGroup; value: number; onChange: (n: number) => void }) {
  return (
    <>
      <span style={{ fontSize: 12 }}>{SIZE_GROUP_LABEL[group]}</span>
      <input type="range" min={70} max={130} step={5} value={value} aria-label={`${SIZE_GROUP_LABEL[group]} fine size`}
        onChange={(e) => onChange(clampFine(Number(e.target.value)))} />
      <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", minWidth: 40, textAlign: "right" }}>{value}%</span>
    </>
  );
}
