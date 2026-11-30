// Domain classification and page-type guesses for the competitor analysis.
// Ported from the REA SEO skill (github.com/NicoSKOOL/rea-seo, common.py).

export type SiteKind =
  | "web"
  | "video"
  | "forum"
  | "platform"
  | "directory"
  | "institution";

export const PAGE_TYPES = [
  "homepage",
  "location page",
  "service page",
  "directory listing",
  "list article",
  "article",
  "tool / rates",
  "forum / social",
  "video",
  "other",
] as const;
export type PageType = (typeof PAGE_TYPES)[number];

const PLATFORMS: Record<string, SiteKind> = {
  "youtube.com": "video",
  "tiktok.com": "video",
  "reddit.com": "forum",
  "quora.com": "forum",
  "facebook.com": "platform",
  "instagram.com": "platform",
  "linkedin.com": "platform",
  "x.com": "platform",
  "twitter.com": "platform",
  "medium.com": "platform",
  "github.com": "platform",
  "wikipedia.org": "platform",
  "substack.com": "platform",
  "pinterest.com": "platform",
};

// Big directories and aggregators. They rank, but they are not the competitor
// a business can copy. Serbian marketplaces and directories are included for
// this fork's market.
const DIRECTORIES = new Set([
  "yelp.com",
  "zillow.com",
  "realtor.com",
  "redfin.com",
  "bbb.org",
  "yellowpages.com",
  "angi.com",
  "homeadvisor.com",
  "thumbtack.com",
  "tripadvisor.com",
  "nerdwallet.com",
  "bankrate.com",
  "forbes.com",
  "lendingtree.com",
  "trustpilot.com",
  "mapquest.com",
  "nextdoor.com",
  "houzz.com",
  "indeed.com",
  "glassdoor.com",
  "amazon.com",
  "ebay.com",
  "expertise.com",
  "birdeye.com",
  "usnews.com",
  "wallethub.com",
  "merchantcircle.com",
  "consumeraffairs.com",
  "investopedia.com",
  "cnet.com",
  "businessinsider.com",
  "manta.com",
  "superpages.com",
  "foursquare.com",
  "clutch.co",
  "g2.com",
  "capterra.com",
  "apple.com",
  "google.com",
  "kupujemprodajem.com",
  "polovniautomobili.com",
  "halooglasi.com",
  "4zida.rs",
  "nekretnine.rs",
  "cityexpert.rs",
  "infostud.com",
  "poslovi.infostud.com",
  "011info.com",
  "021info.com",
  "yellowpages.rs",
  "navidiku.rs",
  "planplus.rs",
  "biznisgroup.rs",
  "ceneje.rs",
  "idealno.rs",
  "shoppster.com",
  "eponuda.com",
  "kupindo.com",
  "limundo.com",
]);

const STOP = new Set(
  (
    "the a an for to of and in on with how what is best vs your my i you it by at or do does near me " +
    "i u na za od do sa se je su da li kako koji koja koje šta sta po iz o pri kod"
  ).split(" "),
);

/** Registrable root: drops www./m. and keeps two labels (three for co.uk-style). */
export function rootDomain(domain: string): string {
  let host = domain.toLowerCase().trim();
  host = host
    .replace(/^https?:\/\//, "")
    .split(/[/?#]/)[0]
    .split(":")[0];
  host = host.replace(/^www\./, "").replace(/^m\./, "");
  const parts = host.split(".").filter(Boolean);
  if (
    parts.length > 2 &&
    parts[parts.length - 2].length <= 3 &&
    parts[parts.length - 1].length === 2
  )
    return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

export function rootOfUrl(url: string): string {
  try {
    return rootDomain(new URL(url).hostname);
  } catch {
    return rootDomain(url);
  }
}

export function kindOf(root: string): SiteKind {
  for (const [platform, kind] of Object.entries(PLATFORMS))
    if (root === platform || root.endsWith(`.${platform}`)) return kind;
  if (DIRECTORIES.has(root)) return "directory";
  if (
    /\.(gov|edu|mil)(\.[a-z]{2})?$/.test(root) ||
    /\.(gov|edu)\.rs$/.test(root)
  )
    return "institution";
  return "web";
}

/** First guess from the URL and title; the report labels it as such. */
export function guessPageType(
  url: string,
  kind: SiteKind,
  title = "",
): PageType {
  let path = "";
  try {
    path = new URL(url).pathname.toLowerCase().replace(/\/+$/, "");
  } catch {
    // Unparseable URLs fall through to the generic rules below.
  }
  const t = title.toLowerCase();
  if (kind === "video") return "video";
  if (kind === "forum" || kind === "platform") return "forum / social";
  if (/^(the )?(top|best|najbolj)/.test(t) && kind !== "web")
    return /\/(blog|news|article|vesti)/.test(path)
      ? "list article"
      : "directory listing";
  if (kind === "directory") return "directory listing";
  if (!path) return "homepage";
  if (
    /\/(blog|news|articles?|guides?|learn|resources|insights|vesti|saveti|clanci?)(\/|$)/.test(
      path,
    )
  )
    return /^(the )?(top|best|najbolj)/.test(t) ? "list article" : "article";
  if (
    /\/(locations?|branch(es)?|areas?|cities|city|offices?|near-me|lokacij[ae]|poslovnice?|prodavnice)(\/|$)/.test(
      path,
    )
  )
    return "location page";
  if (/(calculator|rates?|kalkulator|cene|cenovnik)(\/|$|-)/.test(path))
    return "tool / rates";
  return "service page";
}

export function queryTerms(query: string): string[] {
  return (query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (term) => !STOP.has(term),
  );
}
