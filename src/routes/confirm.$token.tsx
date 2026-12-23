import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, MessageCircle, Package } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { whatsappLink } from "@/data/products";
import {
  ConfirmError,
  answerConfirm,
  getConfirmView,
  type ConfirmView,
} from "@/services/orderConfirmApi";

const money = (n: number | null) =>
  n == null ? "Not available" : `KSh ${Math.round(n).toLocaleString("en-US")}`;

const each = (n: number) =>
  `KSh ${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

const BIG = "inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-full px-6 text-lg font-semibold disabled:opacity-60";

type Load = "loading" | "ready" | "gone" | "error";

/** The page a customer opens from the link staff sent: check the products, then say yes or what is wrong. */
function ConfirmOrderPage() {
  const { token = "" } = useParams();
  const [load, setLoad] = useState<Load>("loading");
  const [view, setView] = useState<ConfirmView | null>(null);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // The address holds a private key: it must not travel on to other sites.
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "referrer";
    meta.content = "no-referrer";
    document.head.appendChild(meta);
    document.title = "Check your order · Moments Packaging";
    return () => meta.remove();
  }, []);

  const fetchView = useCallback(async () => {
    try {
      const next = await getConfirmView(token);
      setView(next);
      setLoad("ready");
      return next;
    } catch (err) {
      setLoad(err instanceof ConfirmError && err.status === 404 ? "gone" : "error");
      return null;
    }
  }, [token]);

  useEffect(() => {
    setLoad("loading");
    void fetchView();
  }, [fetchView]);

  async function answer(kind: "CONFIRMED" | "CHANGES") {
    if (sending) return;
    setSending(true);
    setProblem(null);
    try {
      await answerConfirm(token, kind, kind === "CHANGES" ? note.trim() : undefined);
      setView((v) => (v ? { ...v, status: kind } : v));
    } catch (err) {
      const status = err instanceof ConfirmError ? err.status : 0;
      if (status === 404) setLoad("gone");
      else if (status >= 400 && status < 500 && status !== 429) {
        // Usually already answered. If it still waits for an answer, say that ours did not get through.
        const next = await fetchView();
        if (next?.status === "PENDING") setProblem("Your answer was not accepted. Try again, or message us on WhatsApp.");
      } else setProblem("Your answer was not sent. Check your internet and press the button again.");
    } finally {
      setSending(false);
    }
  }

  const help = (message: string) => (
    <a
      href={whatsappLink(message)}
      target="_blank"
      rel="noopener noreferrer"
      className={`${BIG} mt-4 bg-[#25D366] text-white`}
    >
      <MessageCircle className="h-5 w-5" aria-hidden="true" /> Message us on WhatsApp
    </a>
  );

  return (
    <>
      {/* The shop, behind: there to show whose page this is. It cannot be tapped. */}
      <div aria-hidden="true" inert className="min-h-screen bg-background">
        <SiteHeader />
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="aspect-[3/4] rounded-2xl bg-secondary" />
          ))}
        </div>
      </div>
      <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/50 p-3 sm:p-6">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-title"
          className="mx-auto max-w-lg rounded-2xl bg-card p-5 text-card-foreground shadow-xl sm:p-7"
        >
          <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Moments Packaging
          </p>

          {load === "loading" && (
            <p id="confirm-title" role="status" className="py-10 text-center text-lg">
              Loading your order…
            </p>
          )}

          {load === "gone" && (
            <>
              <h1 id="confirm-title" className="mt-2 font-display text-2xl">
                This link no longer works
              </h1>
              <p className="mt-3 text-base">
                Links like this last 3 days. Ask us for a new one and we will send it.
              </p>
              {help("Hi Moments Packaging, my order confirmation link no longer works.")}
            </>
          )}

          {load === "error" && (
            <>
              <h1 id="confirm-title" className="mt-2 font-display text-2xl">
                We could not load your order
              </h1>
              <p className="mt-3 text-base">Check your internet, then try again.</p>
              <button
                type="button"
                onClick={() => {
                  setLoad("loading");
                  void fetchView();
                }}
                className={`${BIG} mt-4 bg-primary text-primary-foreground`}
              >
                Try again
              </button>
              {help("Hi Moments Packaging, I cannot open my order confirmation link.")}
            </>
          )}

          {load === "ready" && view && (
            <>
              <h1 id="confirm-title" className="mt-2 font-display text-2xl">
                {view.status === "PENDING"
                  ? `${view.firstName ? `${view.firstName}, please` : "Please"} check your order`
                  : view.status === "CONFIRMED"
                    ? "Thank you, your order is confirmed"
                    : view.status === "CHANGES"
                      ? "Thank you, we have your note"
                      : view.status === "USED"
                        ? "Your order has been placed"
                        : "This link no longer works"}
              </h1>
              {view.status === "PENDING" && (
                <p className="mt-2 text-base">
                  These are the items we have for you. Nothing is paid by pressing a button here.
                </p>
              )}
              {view.status === "CONFIRMED" && (
                <p className="mt-2 flex items-start gap-2 text-base">
                  <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
                  We will now finish your order with you. You can close this page.
                </p>
              )}
              {view.status === "CHANGES" && (
                <p className="mt-2 text-base">
                  Our team will contact you to put it right. You can close this page.
                </p>
              )}

              <ul className="mt-4 divide-y divide-border border-y border-border">
                {view.lines.map((line, i) => (
                  <li key={i} className="flex gap-3 py-3">
                    {line.imageUrl ? (
                      <img src={line.imageUrl} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <span className="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-secondary">
                        <Package className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1 text-base">
                      <p className="break-words font-semibold">{line.name}</p>
                      {line.size && <p className="text-muted-foreground">Size: {line.size}</p>}
                      {line.pack && <p className="text-muted-foreground">Pack: {line.pack}</p>}
                      {line.pieces != null && (
                        <p className="text-muted-foreground">Pieces: {line.pieces.toLocaleString("en-US")}</p>
                      )}
                      {line.price != null && <p className="text-muted-foreground">Price per piece: {each(line.price)}</p>}
                      <p className="mt-1 font-semibold">{money(line.lineTotal)}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <dl className="mt-3 space-y-1 text-base">
                <div className="flex justify-between gap-3">
                  <dt>Delivery</dt>
                  <dd>{view.deliveryFee == null ? "Not included yet, we will tell you" : view.deliveryFee === 0 ? "Free" : money(view.deliveryFee)}</dd>
                </div>
                <div className="flex justify-between gap-3 text-xl font-bold">
                  <dt>{view.deliveryFee == null ? "Total before delivery" : "Total"}</dt>
                  <dd>{money(view.total)}</dd>
                </div>
              </dl>

              {view.status === "PENDING" && (
                <div className="mt-5 space-y-3">
                  {problem && (
                    <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-base">
                      {problem}
                    </p>
                  )}
                  {problem && help("Hi Moments Packaging, I could not send my answer about my order.")}
                  {!writing ? (
                    <>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => answer("CONFIRMED")}
                        className={`${BIG} bg-primary text-primary-foreground`}
                      >
                        {sending ? "Sending…" : "Yes, this is my order"}
                      </button>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => setWriting(true)}
                        className={`${BIG} border-2 border-border`}
                      >
                        Something is wrong
                      </button>
                    </>
                  ) : (
                    <>
                      <label htmlFor="confirm-note" className="block text-base font-semibold">
                        What is wrong?
                      </label>
                      <textarea
                        id="confirm-note"
                        autoFocus
                        rows={4}
                        maxLength={500}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="For example: I need the bigger size"
                        className="w-full rounded-xl border border-border bg-background p-3 text-base"
                      />
                      <button
                        type="button"
                        disabled={sending || !note.trim()}
                        onClick={() => answer("CHANGES")}
                        className={`${BIG} bg-primary text-primary-foreground`}
                      >
                        {sending ? "Sending…" : "Send"}
                      </button>
                      <button type="button" disabled={sending} onClick={() => setWriting(false)} className={`${BIG} border-2 border-border`}>
                        Back
                      </button>
                    </>
                  )}
                </div>
              )}

              {view.status !== "PENDING" && (
                <>
                  {help("Hi Moments Packaging, I have a question about my order.")}
                  <Link to="/products" className="mt-4 block text-center text-base font-semibold underline">
                    Visit our shop
                  </Link>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

export default ConfirmOrderPage;
