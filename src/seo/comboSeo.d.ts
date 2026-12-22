// Types for comboSeo.js (plain JS so the Node build scripts can import it too).
export interface ComboSeoEntry {
  card: any;
  detail: any;
}
export interface SitemapUrl {
  loc: string;
  changefreq: string;
  priority: string;
}
export declare function comboPath(slug: string): string;
export declare function loadCombos(
  fetchJson: (url: string) => Promise<any>,
  apiBase: string,
): Promise<ComboSeoEntry[] | null>;
export declare function comboSavingText(card: any): string | null;
export declare function comboPage(entry: ComboSeoEntry): {
  urlPath: string;
  canonicalPath: string;
  title: string;
  description: string;
  image?: string;
  jsonLd: any[];
  body: string;
};
export declare function comboListHtml(combos: ComboSeoEntry[] | null): string;
export declare function llmsComboSection(combos: ComboSeoEntry[] | null, day?: string): string;
export declare function comboSitemapUrls(combos: ComboSeoEntry[] | null, previousXml?: string): SitemapUrl[];
