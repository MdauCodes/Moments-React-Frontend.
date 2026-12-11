import { useState } from "react";
import type { KindFaq } from "@/services/adminComboApi";

export const WHO_FOR_MAX = 600;
export const FAQ_MAX = 8;

/** Moves item `from` to `to` (both inside the list), returning a new list. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const next = list.slice();
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

/** "Who it's for" (max 600) and up to 8 question/answer pairs for one kind of business. */
export function KindExtrasEditor({ whoFor, faqs, onSave }: { whoFor: string; faqs: KindFaq[]; onSave: (whoFor: string, faqs: KindFaq[]) => void | Promise<void> }) {
  const [who, setWho] = useState(whoFor);
  const [list, setList] = useState<KindFaq[]>(faqs);
  const [busy, setBusy] = useState(false);
  const setAt = (i: number, patch: Partial<KindFaq>) => setList((l) => l.map((f, n) => (n === i ? { ...f, ...patch } : f)));
  const clean = list.filter((f) => f.question.trim() && f.answer.trim()).map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }));

  return (
    <details className="admin-panel" style={{ padding: 12 }} data-testid="kind-extras">
      <summary style={{ cursor: "pointer", fontWeight: 600 }}>Who it's for and questions ({clean.length})</summary>
      <label style={{ display: "block", marginTop: 10, fontSize: 13 }}>Who it's for
        <textarea className="admin-input" rows={3} maxLength={WHO_FOR_MAX} value={who} onChange={(e) => setWho(e.target.value)} data-testid="kind-who-for" />
        <span style={{ fontSize: 12, opacity: 0.7 }}>{who.length}/{WHO_FOR_MAX}</span>
      </label>
      <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
        {list.map((f, i) => (
          <div key={i} style={{ display: "grid", gap: 6, padding: 10, border: "1px solid rgba(0,0,0,0.12)", borderRadius: 8 }} data-testid="kind-faq-row">
            <input className="admin-input" placeholder="Question" value={f.question} onChange={(e) => setAt(i, { question: e.target.value })} />
            <textarea className="admin-input" rows={2} placeholder="Answer" value={f.answer} onChange={(e) => setAt(i, { answer: e.target.value })} />
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" className="admin-btn" disabled={i === 0} onClick={() => setList((l) => moveItem(l, i, i - 1))} aria-label="Move question up">Up</button>
              <button type="button" className="admin-btn" disabled={i === list.length - 1} onClick={() => setList((l) => moveItem(l, i, i + 1))} aria-label="Move question down">Down</button>
              <button type="button" className="admin-btn" onClick={() => setList((l) => l.filter((_, n) => n !== i))}>Remove</button>
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" className="admin-btn" disabled={list.length >= FAQ_MAX} onClick={() => setList((l) => [...l, { question: "", answer: "" }])}>Add a question ({list.length}/{FAQ_MAX})</button>
        <button type="button" className="admin-btn admin-btn-primary" disabled={busy}
          onClick={async () => { setBusy(true); try { await onSave(who, clean); } finally { setBusy(false); } }}>Save</button>
      </div>
    </details>
  );
}
