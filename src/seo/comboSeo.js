// Combo pages for search engines and AI assistants: what goes in sitemap.xml, llms.txt and the
// prerendered HTML. Plain JS with no side effects, so both Node build scripts and the tests use it.
import { SITE_ORIGIN, BUSINESS, formatKes } from "./seoData.js";
import { countUnits } from "../lib/uomWords.js";

/** Official address of a combo page: trailing slash, like product pages (see productPath). */
export function comboPath(slug) {
  return `/combos/${encodeURIComponent(slug)}/`;
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const isTestCombo = (c) => /test.(product|combo)/i.test(c.slug ?? "") || /test (product|combo)/i.test(c.name ?? "");

/**
 * The public combos, each with its detail when the store answers for it. Returns null when the list
 * cannot be read: the caller then carries on without combos. A build must never fail on this.
 */
export async function loadCombos(fetchJson, apiBase) {
  let cards;
  try {
    cards = await fetchJson(`${apiBase}/api/v1/combos`);
    if (!Array.isArray(cards)) return null;
  } catch {
    return null;
  }
  const out = [];
  // One at a time: a handful of combos, and the store is rate limited.
  for (const card of cards.filter((c) => c?.slug && c?.name && !isTestCombo(c))) {
    let detail = null;
    try {
      detail = await fetchJson(`${apiBase}/api/v1/combos/${encodeURIComponent(card.slug)}`);
    } catch {
      /* the list card alone is enough for a page */
    }
    out.push({ card: detail?.combo ? { ...card, ...detail.combo } : card, detail });
  }
  return out;
}

function lineText(i) {
  const name = i.productName ?? i.name;
  const quantity = i.quantity ?? 1;
  const per = i.packQuantity ?? 1;
  const amount = i.packName
    ? `${quantity} × ${i.packName}`
    : per > 1
      ? `${quantity} × pack of ${per}`
      : countUnits(quantity, i.unit ?? "PCS");
  return `${name}: ${amount}`;
}

/** The shop's saving rule (src/lib/comboSaving.ts): percent under KSh 100, shillings from there. */
export function comboSavingText(card) {
  const saving = Number(card.saving ?? 0);
  if (card.price == null || !(saving > 0)) return null;
  if (Math.round(saving) >= 100) return `Save ${formatKes(Math.round(saving))}`;
  const percent = Math.round(Number(card.percent ?? (saving / (Number(card.price) + saving)) * 100) * 10) / 10;
  return percent > 0 ? `${percent}% off` : null;
}

/** One prerendered combo page, in the shape scripts/prerender-seo.mjs renders. */
export function comboPage({ card, detail }) {
  const canonicalPath = comboPath(card.slug);
  const urlPath = canonicalPath.replace(/\/$/, "");
  const items = detail?.items?.length ? detail.items : (card.itemsPreview ?? []);
  const price = card.price != null ? Number(card.price) : null;
  const saving = comboSavingText(card);
  const lines = items.map(lineText);
  const about = String(detail?.description ?? card.description ?? "").trim();
  const title = `${card.name} combo${price != null ? ` — ${formatKes(price)}` : ""} | Moments Packaging`;
  const description = [
    `${card.name}: a packaging combo from Moments Packaging Kenya`,
    price != null ? ` at ${formatKes(price)}` : "",
    saving ? ` (${saving})` : "",
    items.length ? `, with ${items.map((i) => i.productName ?? i.name).join(", ")}` : "",
    ".",
  ]
    .join("")
    .slice(0, 300);
  const image = card.pictureUrl || items.find((i) => i.imageUrl)?.imageUrl || undefined;
  const url = `${SITE_ORIGIN}${canonicalPath}`;
  // Say "in stock" only when the store says so: a reason it cannot be bought, or no price, is not stock.
  const stock =
    card.inStock === false ? "out" : card.inStock === true && !card.unavailableReason && price != null ? "in" : null;

  const body = `<nav aria-label="Breadcrumb" class="mpk-pr-crumbs"><a href="/">Home</a> / <a href="/combos">Combos</a> / <span>${esc(card.name)}</span></nav>
<article>
<h1>${esc(card.name)}</h1>
${image ? `<img src="${esc(image)}" alt="${esc(card.name)}" loading="lazy" />` : ""}
${price != null ? `<p class="mpk-pr-price">${esc(formatKes(price))}</p>` : ""}
${saving ? `<p><strong>${esc(saving)}</strong> compared with buying these one by one.</p>` : ""}
${stock === "out" ? "<p>Out of stock — ask us about restock dates</p>" : stock === "in" ? "<p>In stock</p>" : "<p>Ask us whether this combo is available</p>"}
${about ? `<p>${esc(about)}</p>` : ""}
${lines.length ? `<h2>What is in this combo</h2><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
<p>Order online and pay with M-Pesa, or call or WhatsApp <a href="tel:${BUSINESS.phoneIntl}">${esc(BUSINESS.phoneDisplay)}</a>.</p>
</article>`;

  const product = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: card.name,
    description,
    ...(image ? { image } : {}),
    category: "Combos",
    // No price from the store means no Offer: never a made-up or zero price.
    ...(price != null
      ? {
          offers: {
            "@type": "Offer",
            url,
            priceCurrency: "KES",
            price,
            ...(stock ? { availability: `https://schema.org/${stock === "in" ? "InStock" : "OutOfStock"}` } : {}),
            itemCondition: "https://schema.org/NewCondition",
            seller: { "@type": "Organization", name: BUSINESS.legalName },
          },
        }
      : {}),
  };
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      ["/", "Home"],
      ["/combos", "Combos"],
      [canonicalPath, card.name],
    ].map(([href, name], n) => ({ "@type": "ListItem", position: n + 1, name, item: `${SITE_ORIGIN}${href}` })),
  };
  return { urlPath, canonicalPath, title, description, image, jsonLd: [product, breadcrumbs], body };
}

/** The list of real links shown on the prerendered /combos page. */
export function comboListHtml(combos) {
  if (!combos?.length) return "";
  return `<section><h2>Our combos</h2><ul>${combos
    .map(({ card }) => {
      const price = card.price != null ? ` — ${formatKes(card.price)}` : "";
      const saving = comboSavingText(card);
      return `<li><a href="${esc(comboPath(card.slug))}">${esc(card.name)}</a>${esc(price)}${saving ? ` (${esc(saving)})` : ""}</li>`;
    })
    .join("")}</ul></section>`;
}

/** The dated combos section appended to dist/llms.txt. */
export function llmsComboSection(combos, day = new Date().toISOString().slice(0, 10)) {
  if (!combos?.length) return "";
  return `
## Combos (sets sold together at one price, ${day})

${combos
  .map(({ card, detail }) => {
    const items = detail?.items?.length ? detail.items : (card.itemsPreview ?? []);
    const price = card.price != null ? formatKes(card.price) : "price not available";
    const saving = comboSavingText(card);
    return `- [${card.name}](${comboPath(card.slug)}): ${price}${saving ? `, ${saving}` : ""}${items.length ? `. Includes: ${items.map(lineText).join("; ")}` : ""}`;
  })
  .join("\n")}
`;
}

/**
 * Sitemap entries for combos. When the store could not be read (combos is null), the combo pages
 * already listed in the previous sitemap are kept rather than dropped.
 */
export function comboSitemapUrls(combos, previousXml = "") {
  const entry = (loc) => ({ loc, changefreq: "weekly", priority: "0.8" });
  if (combos) return combos.map(({ card }) => entry(comboPath(card.slug)));
  return [...previousXml.matchAll(/<loc>[^<]*?(\/combos\/[^<]+)<\/loc>/g)].map((m) => entry(m[1]));
}
