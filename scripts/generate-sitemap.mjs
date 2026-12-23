#!/usr/bin/env node
// Regenerates public/sitemap.xml from the real product/blog catalog before every build.
//
// Why this exists: an SEO audit (2026-08-29) found the previous sitemap was a static,
// hand-written 12-URL file with ZERO product or category pages, and — worse — included pages
// that should never be indexed at all (/cart, /checkout, /login, /order-confirmation,
// /orders/track). Combined with product cards not being real crawlable <a href> links, Google
// had almost no path to any individual product page. This script fixes the sitemap half of that;
// ProductCard.tsx's Link fix fixes the crawlable-link half.
//
// INTENTIONALLY duplicates the API base URL rather than importing src/config/api.ts — matches
// that file's own "intentionally different per branch" convention, and a plain Node script can't
// import a .ts file without an extra build step. Keep this in sync with api.ts on this branch.
//
// Points at the PRODUCTION backend (matches PROD_API_BASE in src/config/api.ts): the sitemap is
// only ever submitted for momentspackaging.com, so it must reflect what's live there — the
// staging backend was also cost-paused, which left this fetch failing and the sitemap frozen.
const API_BASE = "https://store-api.momentspackaging.com";

// Product/blog URLs carry a trailing slash — the canonical form (see productPath's comment in
// src/seo/seoData.js for why Render needs it).
import { productPath, blogPath } from "../src/seo/seoData.js";
import {
  SHOP_PAGES,
  INDUSTRY_PAGES,
  shopPath,
  industryPath,
  shopPageIncludes,
} from "../src/seo/landingPages.js";
import { GUIDE_PAGES, GUIDE_UPDATED } from "../src/seo/guidePages.js";
import { loadCombos, comboSitemapUrls } from "../src/seo/comboSeo.js";

// The four original in-repo blog posts (src/data/blogs.ts) — not in the backend `blogs` table,
// but they render on /blog (see api.ts mergeStaticBlogs), so they belong in the sitemap too.
const STATIC_BLOG_SLUGS = [
  "kraft-vs-coated-which-bag-fits-your-shop",
  "why-double-wall-cups-stop-burning-fingers",
  "the-westlands-juice-bar-that-doubled-orders",
  "new-eco-mailer-range-now-shipping",
];

// Sitemap URLs are always canonical production URLs regardless of which branch/backend this
// script pulls product data from — staging is never submitted to Search Console.
const SITE_ORIGIN = "https://momentspackaging.com";

const STATIC_PAGES = [
  { loc: "/", changefreq: "weekly", priority: "1.0" },
  { loc: "/discover", changefreq: "monthly", priority: "0.7" },
  { loc: "/products", changefreq: "weekly", priority: "0.9" },
  { loc: "/combos", changefreq: "weekly", priority: "0.9" },
  // Guide pages (src/seo/guidePages.js): canonical with a trailing slash, like the hubs.
  ...GUIDE_PAGES.map((g) => ({
    loc: g.path,
    lastmod: GUIDE_UPDATED,
    changefreq: "weekly",
    priority: "0.9",
  })),
  { loc: "/company-profile", changefreq: "monthly", priority: "0.8" },
  { loc: "/industries", changefreq: "monthly", priority: "0.7" },
  { loc: "/sustainability", changefreq: "monthly", priority: "0.6" },
  { loc: "/contact", changefreq: "monthly", priority: "0.7" },
  { loc: "/enterprise-quote", changefreq: "monthly", priority: "0.6" },
  { loc: "/blog", changefreq: "weekly", priority: "0.6" },
  { loc: "/faq", changefreq: "monthly", priority: "0.5" },
  { loc: "/how-it-works", changefreq: "monthly", priority: "0.5" },
  { loc: "/payment-methods", changefreq: "monthly", priority: "0.4" },
  { loc: "/careers", changefreq: "monthly", priority: "0.4" },
  { loc: "/become-a-partner", changefreq: "monthly", priority: "0.4" },
  { loc: "/privacy", changefreq: "yearly", priority: "0.3" },
  { loc: "/terms", changefreq: "yearly", priority: "0.3" },
  { loc: "/refunds", changefreq: "yearly", priority: "0.3" },
  { loc: "/accessibility-policy", changefreq: "yearly", priority: "0.3" },
  { loc: "/rewards-terms", changefreq: "yearly", priority: "0.3" },
];

// Deliberately excluded, never add these back: /cart, /checkout, /login, /order-confirmation,
// /orders/track, /manage-my-data, /staff, /style-guide, /account-options and the account-type
// info pages — all either transactional/user-specific with no unique indexable content, or
// (for /staff, /style-guide) internal-only.

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function fetchAllProducts() {
  const urls = [];
  const names = [];
  let page = 0;
  for (;;) {
    const res = await fetch(`${API_BASE}/api/v1/public/products?page=${page}&size=100`);
    if (!res.ok) throw new Error(`products page ${page} failed: ${res.status}`);
    const data = await res.json();
    for (const p of data.content ?? []) {
      // The public catalog has no "is this a real product" flag (checked Product.java — only
      // deleted/merchandising booleans exist) — at least one literal "TEST PRODUCT - Ksh 1 (A)"
      // is live in production right now, so filter obvious dev-test data out of the sitemap by
      // name/slug. This is a stopgap for the sitemap only; the underlying test product is still
      // live and purchasable on the real storefront — worth cleaning up separately in admin.
      const isObviousTestProduct =
        /test.product/i.test(p.slug ?? "") || /test product/i.test(p.name ?? "");
      if (p.slug && !isObviousTestProduct) {
        names.push({ name: p.name });
        urls.push({
          loc: productPath(p.slug),
          lastmod: p.updatedAt,
          changefreq: "weekly",
          priority: "0.7",
        });
      }
    }
    if (data.last || !data.content?.length) break;
    page += 1;
  }
  return { urls, names };
}

/**
 * Buyer-intent hubs (src/seo/landingPages.js) — only those the catalogue has products for, the
 * same rule scripts/prerender-seo.mjs uses to decide which hub pages to write. Industry hubs
 * always exist.
 */
function landingUrls(products) {
  const shops = SHOP_PAGES.filter((page) => products.some((p) => shopPageIncludes(page, p))).map(
    (page) => ({ loc: shopPath(page.slug), changefreq: "weekly", priority: "0.8" }),
  );
  const industries = INDUSTRY_PAGES.map((page) => ({
    loc: industryPath(page.slug),
    changefreq: "monthly",
    priority: "0.7",
  }));
  return [...shops, ...industries];
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json();
}

async function fetchAllBlogPosts() {
  const res = await fetch(`${API_BASE}/api/v1/public/blogs`);
  if (!res.ok) throw new Error(`blogs failed: ${res.status}`);
  const posts = await res.json();
  const backend = (posts ?? [])
    .filter((b) => b.slug)
    .map((b) => ({
      loc: blogPath(b.slug),
      lastmod: b.updatedAt ?? b.publishedAt,
      changefreq: "monthly",
      priority: "0.6",
    }));
  // Add the in-repo static posts that aren't in the backend (see api.ts mergeStaticBlogs).
  const backendSlugs = new Set(backend.map((u) => u.loc));
  const statics = STATIC_BLOG_SLUGS.filter((s) => !backendSlugs.has(blogPath(s))).map((s) => ({
    loc: blogPath(s),
    changefreq: "monthly",
    priority: "0.6",
  }));
  return [...backend, ...statics];
}

function buildXml(urls) {
  const entries = urls
    .map((u) => {
      const lastmodTag = u.lastmod
        ? `\n    <lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>`
        : "";
      return `  <url>
    <loc>${escapeXml(SITE_ORIGIN + u.loc)}</loc>${lastmodTag}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

async function main() {
  const { writeFile, readFile } = await import("node:fs/promises");
  const { fileURLToPath } = await import("node:url");
  const path = await import("node:path");
  const outPath = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "public",
    "sitemap.xml",
  );

  let dynamicUrls = [];
  try {
    const [products, posts] = await Promise.all([fetchAllProducts(), fetchAllBlogPosts()]);
    // Combos have their own catch: if only they fail, the ones already listed stay listed.
    const combos = await loadCombos(fetchJson, API_BASE);
    if (!combos) console.warn("[generate-sitemap] Couldn't fetch combos — keeping those already listed.");
    const previous = combos ? "" : await readFile(outPath, "utf8").catch(() => "");
    dynamicUrls = [
      ...landingUrls(products.names),
      ...comboSitemapUrls(combos, previous),
      ...products.urls,
      ...posts,
    ];
  } catch (err) {
    // Never fail the whole build over a transient API hiccup — keep whatever sitemap.xml already
    // exists on disk (committed from the last successful run) rather than overwriting it with an
    // empty/partial one.
    console.warn(
      `[generate-sitemap] Couldn't fetch catalog (${err.message}) — leaving existing public/sitemap.xml untouched.`,
    );
    return;
  }

  const xml = buildXml([...STATIC_PAGES, ...dynamicUrls]);
  await writeFile(outPath, xml, "utf8");
  console.log(
    `[generate-sitemap] Wrote ${STATIC_PAGES.length + dynamicUrls.length} URLs to public/sitemap.xml`,
  );
}

main();
