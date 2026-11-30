import { sort } from "remeda";
import { Parser } from "htmlparser2";
import { normalizeAndValidateStartUrl } from "@/server/lib/audit/url-policy";
import { isRecord } from "@/server/lib/dataforseo/envelope";
import { APP_URL } from "@/shared/brand";
import { queryTerms } from "./domains";
import type { Heading, LiveChecks, OnPage, TargetSite } from "./types";

// The free half of the analysis: each compared page and its site are read
// directly (HTML, robots.txt, llms.txt, sitemap, homepage links). Ported from
// the REA SEO skill's teardown.py.

const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "PerplexityBot",
  "Google-Extended",
  "CCBot",
  "Applebot-Extended",
];

const USER_AGENT = `Mozilla/5.0 (compatible; RankloupeCompetitorAnalysis/1.0; +${APP_URL})`;
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 4;
const MAX_SITEMAP_FILES = 12;
const MAX_SITEMAP_URLS = 6000;

type Fetched = { url: string; status: number; body: string };

async function readBounded(response: Response): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * GET an untrusted URL. Every hop, the first included, passes the SSRF guard
 * before it is fetched; redirects are followed by hand for that reason.
 */
async function get(url: string): Promise<Fetched | null> {
  let current = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      current = await normalizeAndValidateStartUrl(current);
      const response = await fetch(current, {
        headers: { "user-agent": USER_AGENT, accept: "text/html,*/*" },
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        current = new URL(location, current).toString();
        continue;
      }
      const body = await readBounded(response);
      return { url: current, status: response.status, body: body ?? "" };
    }
  } catch {
    // Blocked, unreachable or timed out: the check reads as "not found".
  }
  return null;
}

const ok = (page: Fetched | null): page is Fetched =>
  page !== null && page.status < 400;

const words = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? [];

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function resolve(href: string, base: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function schemaTypes(blocks: string[]): string[] {
  const types = new Set<string>();
  for (const block of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(block);
    } catch {
      types.add("(invalid JSON-LD)");
      continue;
    }
    const stack: unknown[] = [data];
    while (stack.length) {
      const value = stack.pop();
      if (Array.isArray(value)) stack.push(...(value as unknown[]));
      else if (isRecord(value)) {
        const type = value["@type"];
        for (const t of Array.isArray(type) ? type : type ? [type] : [])
          types.add(String(t));
        stack.push(...Object.values(value));
      }
    }
  }
  return sort([...types], (a, b) => a.localeCompare(b));
}

type ParsedHtml = {
  title: string;
  metaDescription: string;
  canonical: string | null;
  headings: Heading[];
  jsonLd: string[];
  links: string[];
  images: number;
  imagesWithAlt: number;
  text: string;
};

function parseHtml(html: string): ParsedHtml {
  const out: ParsedHtml = {
    title: "",
    metaDescription: "",
    canonical: null,
    headings: [],
    jsonLd: [],
    links: [],
    images: 0,
    imagesWithAlt: 0,
    text: "",
  };
  const text: string[] = [];
  let skipDepth = 0;
  let inTitle = false;
  // Fields on an object, not `let`s: TS does not track assignments made
  // inside the parser callbacks and would narrow the locals to null.
  const open: {
    heading: { level: number; text: string } | null;
    jsonLd: string | null;
  } = { heading: null, jsonLd: null };
  const parser = new Parser(
    {
      onopentag(name, attrs) {
        if (name === "script" && attrs.type === "application/ld+json")
          open.jsonLd = "";
        if (["script", "style", "noscript", "template"].includes(name))
          skipDepth++;
        if (name === "title") inTitle = true;
        if (/^h[1-4]$/.test(name))
          open.heading = { level: Number(name[1]), text: "" };
        if (name === "meta" && attrs.name?.toLowerCase() === "description")
          out.metaDescription = attrs.content ?? "";
        if (
          name === "link" &&
          attrs.rel?.toLowerCase().split(/\s+/).includes("canonical")
        )
          out.canonical = attrs.href ?? null;
        if (name === "a" && attrs.href) out.links.push(attrs.href);
        if (name === "img") {
          out.images++;
          if (attrs.alt?.trim()) out.imagesWithAlt++;
        }
      },
      ontext(data) {
        if (open.jsonLd !== null) open.jsonLd += data;
        if (inTitle) out.title += data;
        if (skipDepth) return;
        if (open.heading) open.heading.text += data;
        text.push(data);
      },
      onclosetag(name) {
        if (name === "script" && open.jsonLd !== null) {
          out.jsonLd.push(open.jsonLd);
          open.jsonLd = null;
        }
        if (["script", "style", "noscript", "template"].includes(name))
          skipDepth = Math.max(0, skipDepth - 1);
        if (name === "title") inTitle = false;
        if (open.heading && name === `h${open.heading.level}`) {
          const value = open.heading.text.replace(/\s+/g, " ").trim();
          if (value) out.headings.push([open.heading.level, value]);
          open.heading = null;
        }
      },
    },
    { decodeEntities: true, lowerCaseTags: true },
  );
  parser.write(html);
  parser.end();
  out.title = out.title.replace(/\s+/g, " ").trim();
  out.text = text.join(" ");
  return out;
}

function onPage(page: Fetched | null, terms: string[]): OnPage {
  if (page === null) return { error: "fetch failed (no response)" };
  if (page.status >= 400) return { error: `fetch failed (${page.status})` };
  const html = parseHtml(page.body);
  const host = hostOf(page.url);
  const links = html.links
    .map((href) => resolve(href, page.url))
    .filter((url): url is string => url !== null);
  const internal = links.filter((url) => hostOf(url) === host);
  const types = schemaTypes(html.jsonLd);
  const title = html.title.toLowerCase();
  const text = html.text.toLowerCase();
  const canonical = html.canonical ? resolve(html.canonical, page.url) : null;
  return {
    title: html.title,
    titleLen: html.title.length,
    titleHasTerms: terms.filter((t) => title.includes(t)).length,
    metaDescriptionLen: html.metaDescription.length,
    canonicalSelf:
      canonical !== null &&
      canonical.replace(/\/$/, "") === page.url.replace(/\/$/, ""),
    h1Count: html.headings.filter(([level]) => level === 1).length,
    headings: html.headings.slice(0, 80),
    schemaTypes: types,
    hasFaqSchema: types.includes("FAQPage"),
    internalUnique: new Set(internal.map((url) => url.split("#")[0])).size,
    images: html.images,
    imagesWithAlt: html.imagesWithAlt,
    rawWords: words(html.text).length,
    termMentions: terms.reduce(
      (sum, term) => sum + (text.split(term).length - 1),
      0,
    ),
  };
}

/** AI bot verdicts from robots.txt (a missing file allows all), plus sitemaps. */
function robots(file: Fetched | null) {
  if (!ok(file))
    return {
      bots: Object.fromEntries(AI_BOTS.map((bot) => [bot, true])),
      sitemaps: [] as string[],
    };
  const groups = new Map<string, [string, string][]>();
  const sitemaps: string[] = [];
  let current: string[] = [];
  let lastWasAgent = false;
  for (const raw of file.body.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!lastWasAgent) current = [];
      current.push(value.toLowerCase());
      if (!groups.has(value.toLowerCase())) groups.set(value.toLowerCase(), []);
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") sitemaps.push(value);
    else if (key === "allow" || key === "disallow")
      for (const agent of current) groups.get(agent)?.push([key, value]);
  }
  const allowed = (bot: string) => {
    const rules = groups.get(bot.toLowerCase()) ?? groups.get("*") ?? [];
    const blocked = rules.some(([k, v]) => k === "disallow" && v === "/");
    const reopened = rules.some(([k, v]) => k === "allow" && v === "/");
    return !blocked || reopened;
  };
  return {
    bots: Object.fromEntries(AI_BOTS.map((bot) => [bot, allowed(bot)])),
    sitemaps,
  };
}

async function sitemapUrlCount(origin: string, hinted: string[]) {
  const queue = hinted.length
    ? [...hinted]
    : ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"].map(
        (path) => `${origin}${path}`,
      );
  const seen = new Set<string>();
  let urls = 0;
  while (
    queue.length &&
    urls < MAX_SITEMAP_URLS &&
    seen.size < MAX_SITEMAP_FILES
  ) {
    const next = queue.shift()!;
    if (seen.has(next)) continue;
    seen.add(next);
    const file = await get(next);
    if (!ok(file)) continue;
    const locs = [...file.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map(
      (match) => match[1],
    );
    if (/<sitemapindex/i.test(file.body)) queue.push(...locs);
    else urls += locs.length;
  }
  return urls ? Math.min(urls, MAX_SITEMAP_URLS) : null;
}

/** Free live checks for one compared site. */
export async function liveChecks(
  site: TargetSite,
  primary: string,
): Promise<LiveChecks> {
  const terms = queryTerms(primary);
  const origin = new URL(site.url).origin;
  const [page, robotsFile, llms, home] = await Promise.all([
    get(site.url),
    get(`${origin}/robots.txt`),
    get(`${origin}/llms.txt`),
    get(`${origin}/`),
  ]);
  const rules = robots(robotsFile);
  const pagePath = new URL(site.url).pathname.replace(/\/$/, "") || "/";
  let linkedFromHome: boolean | null = null;
  if (pagePath === "/") linkedFromHome = true;
  else if (ok(home))
    linkedFromHome = parseHtml(home.body).links.some((href) => {
      const url = resolve(href, home.url);
      return (
        url !== null &&
        (new URL(url).pathname.replace(/\/$/, "") || "/") === pagePath
      );
    });
  return {
    onpage: onPage(page, terms),
    bots: rules.bots,
    llmsTxt:
      llms === null
        ? null
        : llms.status === 200 &&
          !llms.body.slice(0, 500).toLowerCase().includes("<html") &&
          llms.body.length > 20,
    sitemapUrls: await sitemapUrlCount(origin, rules.sitemaps),
    pageDepth: pagePath.split("/").filter(Boolean).length,
    pageLinkedFromHome: linkedFromHome,
  };
}

/** Heading words at least two rivals use that the site's headings never do. */
export function sharedTopics(rivals: Heading[][], you: Heading[]): string[] {
  const tokens = (headings: Heading[]) =>
    new Set(
      headings.flatMap(([, text]) =>
        words(text).filter((w) => w.length > 3 && !/^\d+$/.test(w)),
      ),
    );
  const mine = tokens(you);
  const counts = new Map<string, number>();
  for (const headings of rivals)
    for (const word of tokens(headings))
      if (!mine.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
  const need = rivals.length > 1 ? 2 : 1;
  return sort(
    [...counts].filter(([, count]) => count >= need).map(([word]) => word),
    (a, b) => a.localeCompare(b),
  ).slice(0, 40);
}
