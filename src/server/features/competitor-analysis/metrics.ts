import { firstBy } from "remeda";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { parseDataforseoAnswer } from "@/server/features/ai-visibility/providers/dataforseoEvidence";
import { createDataforseoClient } from "@/server/lib/dataforseo";
import { isAdsKeyword } from "@/server/lib/dataforseo/google-ads";
import { rootDomain } from "./domains";
import type {
  AnalysisInput,
  Gbp,
  MetricsState,
  RivalsState,
  SerpState,
  SiteMetrics,
} from "./types";
import { num, paidGate, record, str } from "./values";

// Step 3 of the paid half: authority, traffic, speed, Business Profile and AI
// numbers for every compared site, through the metered DataForSEO client.

const EMPTY_METRICS: SiteMetrics = {
  rank: null,
  referringDomains: null,
  referringDomainsNofollow: null,
  spamScore: null,
  pageReferringDomains: null,
  etv: null,
  performance: null,
  lcpMs: null,
  cls: null,
  created: null,
  brandVolume: null,
  llmMentions: null,
  gbp: null,
  gptMentioned: null,
};

function toGbp(listing: Record<string, unknown>): Gbp {
  const rating = record(listing.rating);
  const attributes = record(record(listing.attributes).available_attributes);
  const services = attributes.service_options;
  const extra = listing.additional_categories;
  return {
    name: str(listing.title),
    city: str(record(listing.address_info).city),
    category: str(listing.category),
    extraCategories: Array.isArray(extra) ? extra.length : 0,
    rating: num(rating.value),
    reviews: num(rating.votes_count),
    photos: num(listing.total_photos),
    services: Array.isArray(services) ? services.length : null,
    updated: str(listing.last_updated_time)?.slice(0, 10) ?? null,
  };
}

/**
 * Step 3: authority, traffic, speed, profile and AI numbers for every site.
 * Each call stands alone: a failure leaves its fields null and is listed in
 * `missing`, the way the skill leaves a failed MCP call empty.
 */
export async function collectMetrics(
  input: AnalysisInput,
  rivals: RivalsState,
  serp: SerpState,
  customer: BillingCustomerContext,
): Promise<MetricsState> {
  const client = createDataforseoClient(customer);
  const market = {
    locationCode: input.locationCode,
    languageCode: input.languageCode,
  };
  const sites = serp.sites;
  const roots = sites.map((s) => s.root);
  const missing = new Set<string>();
  let calls = 0;
  const gate = paidGate(3);
  const attempt = async <T>(name: string, run: () => Promise<T>) => {
    calls++;
    try {
      return await gate(run);
    } catch (error) {
      console.warn(`[competitor-analysis] ${name} failed:`, error);
      missing.add(name);
      return null;
    }
  };

  const brands = [
    ...new Set(sites.map((s) => s.brand.toLowerCase()).filter(isAdsKeyword)),
  ];
  const [
    domainSummaries,
    pageSummaries,
    overviews,
    lighthouse,
    mentions,
    whois,
    brandVolumes,
    listings,
    gap,
    chatgpt,
  ] = await Promise.all([
    Promise.all(
      roots.map((target) =>
        attempt("backlinks", () => client.backlinks.summary({ target })),
      ),
    ),
    Promise.all(
      sites.map((s) =>
        attempt("backlinks", () =>
          client.backlinks.summary({ target: s.url, includeSubdomains: false }),
        ),
      ),
    ),
    Promise.all(
      roots.map((target) =>
        attempt("traffic", () =>
          client.domain.rankOverview({ target, ...market }),
        ),
      ),
    ),
    Promise.all(
      sites.map((s) =>
        attempt("lighthouse", () =>
          client.lighthouse.live({ url: s.url, strategy: "desktop" }),
        ),
      ),
    ),
    Promise.all(
      roots.map((domain) =>
        attempt("ai_mentions", () =>
          client.aiSearch.aggregatedMetrics({
            target: { domain },
            platform: "google",
            ...market,
          }),
        ),
      ),
    ),
    attempt("whois", () =>
      client.competitorAnalysis.whoisOverview({ domains: roots }),
    ),
    brands.length
      ? attempt("brand_volume", () =>
          client.keywords.adsSearchVolume({ keywords: brands, ...market }),
        )
      : null,
    attempt("business_profile", () =>
      client.competitorAnalysis.businessListingsByDomain({
        domains: roots.flatMap((root) => [root, `www.${root}`]),
        limit: 40,
      }),
    ),
    roots.length > 2
      ? attempt("link_gap", () =>
          client.competitorAnalysis.domainIntersection({
            targets: roots.slice(1),
            excludeTargets: [roots[0]],
            limit: 15,
          }),
        )
      : null,
    attempt("chatgpt", async () => {
      const [answer] = await client.aiSearch.trackingLiveBatch([
        {
          engine: "chatgpt",
          ...market,
          task: { tag: crypto.randomUUID(), prompt: rivals.primary },
        },
      ]);
      if (answer.status === "rejected") throw answer.reason;
      if (answer.value.status === "failed")
        throw new Error(answer.value.message);
      return parseDataforseoAnswer(answer.value.result, "chatgpt");
    }),
  ]);

  const answerText = chatgpt?.answerText.toLowerCase() ?? null;
  const metrics: Record<string, SiteMetrics> = {};
  sites.forEach((site, index) => {
    const summary = record(domainSummaries[index]);
    // Branches and staff listings come back too: keep the most reviewed.
    const listing = firstBy(
      (listings?.items ?? []).filter((item) => {
        const domain = str(item.domain);
        return domain !== null && rootDomain(domain) === site.root;
      }),
      [(item) => num(record(item.rating).votes_count) ?? 0, "desc"],
    );
    const lh = lighthouse[index];
    const whoisRow = whois?.items.find(
      (item) => rootDomain(str(item.domain) ?? "") === site.root,
    );
    const brandRow = brandVolumes?.find(
      (item) => item.keyword === site.brand.toLowerCase(),
    );
    metrics[site.root] = {
      ...EMPTY_METRICS,
      rank: num(summary.rank),
      referringDomains: num(summary.referring_domains),
      referringDomainsNofollow: num(summary.referring_domains_nofollow),
      spamScore:
        num(record(summary.info).target_spam_score) ??
        num(summary.backlinks_spam_score),
      // A page with no links comes back without the field: that is 0.
      pageReferringDomains: pageSummaries[index]
        ? (num(pageSummaries[index].referring_domains) ?? 0)
        : null,
      etv: num(overviews[index]?.[0]?.metrics?.organic?.etv),
      performance: lh?.scores.performance ?? null,
      lcpMs: lh?.metrics.largestContentfulPaint.numericValue ?? null,
      cls: lh?.metrics.cumulativeLayoutShift.numericValue ?? null,
      created: str(whoisRow?.created_datetime)?.slice(0, 10) ?? null,
      brandVolume: brandRow ? (brandRow.search_volume ?? 0) : null,
      llmMentions: mentions[index]
        ? (mentions[index].platform?.[0]?.mentions ?? 0)
        : null,
      gbp: listing ? toGbp(listing) : null,
      gptMentioned:
        answerText === null
          ? null
          : answerText.includes(site.root) ||
            answerText.includes(
              (listing ? str(listing.title) : null)?.toLowerCase() ??
                site.brand.toLowerCase(),
            ),
    };
  });

  return {
    sites: metrics,
    linkGap: {
      total: gap?.totalCount ?? null,
      items: (gap?.items ?? []).map((item) => {
        const entry = record(record(item.domain_intersection)["1"]);
        return {
          domain: str(entry.target) ?? "",
          rank: num(entry.rank),
          spam: num(entry.backlinks_spam_score),
        };
      }),
    },
    chatgptSources: [
      ...new Set((chatgpt?.citations ?? []).map((c) => rootDomain(c.domain))),
    ],
    missing: [...missing],
    calls,
  };
}
