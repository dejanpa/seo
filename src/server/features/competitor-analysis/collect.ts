import { sort } from "remeda";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { createDataforseoClient } from "@/server/lib/dataforseo";
import { AppError } from "@/server/lib/errors";
import { guessPageType, kindOf, rootDomain, rootOfUrl } from "./domains";
import { pickKeywords, pickRivals, type KeywordCandidate } from "./plan";
import type {
  AnalysisInput,
  LocalPackEntry,
  Positions,
  RivalRow,
  RivalsState,
  SerpRow,
  SerpState,
  TargetSite,
} from "./types";
import { num, paidGate, record, str } from "./values";

// Steps 1 and 2 of the paid half: the keyword set, the rivals and the live
// results page. Every DataForSEO call goes through the metered client, so it
// is reserved and settled against the org's credits like any other feature.

const MAX_RIVALS = 3;
const BLOG_PATH =
  /\/(blog|news|articles?|guides?|learn|resources|vesti|saveti|clanci?)(\/|$)/;

type Client = ReturnType<typeof createDataforseoClient>;

/** The site's own commercial keywords, best first, for automatic selection. */
async function rankedCandidates(
  client: Client,
  input: AnalysisInput,
): Promise<KeywordCandidate[]> {
  const { items } = await client.domain.rankedKeywords({
    target: input.site,
    locationCode: input.locationCode,
    languageCode: input.languageCode,
    limit: 150,
    orderBy: ["keyword_data.keyword_info.search_volume,desc"],
    filters: [
      ["ranked_serp_element.serp_item.rank_group", "<=", 30],
      "and",
      ["keyword_data.keyword_info.search_volume", ">=", 10],
    ],
  });
  const candidates: KeywordCandidate[] = [];
  for (const item of items) {
    const keyword = item.keyword_data?.keyword?.trim().toLowerCase();
    const serpItem = record(item.ranked_serp_element?.serp_item);
    const url = str(serpItem.url) ?? "";
    let path = "/";
    try {
      path = new URL(url).pathname;
    } catch {
      // Keep the root path for an unparseable URL.
    }
    if (!keyword || BLOG_PATH.test(path)) continue;
    candidates.push({
      keyword,
      volume: item.keyword_data?.keyword_info?.search_volume ?? null,
      position: num(serpItem.rank_group),
      path,
    });
  }
  return candidates;
}

/** Step 1: the keyword set and the three sites that outrank the site most. */
export async function chooseRivals(
  input: AnalysisInput,
  customer: BillingCustomerContext,
): Promise<RivalsState> {
  const client = createDataforseoClient(customer);
  let calls = 0;
  let keywords = input.keywords.map((keyword) => ({
    keyword: keyword.trim().toLowerCase(),
    volume: null as number | null,
  }));
  if (!keywords.length) {
    calls++;
    const candidates = await rankedCandidates(client, input);
    if (!candidates.length)
      throw new AppError(
        "VALIDATION_ERROR",
        "Sajt se ne rangira ni za jednu komercijalnu ključnu reč u prvih 30. Unesite ključne reči ručno.",
      );
    const picked = await pickKeywords(candidates, input, customer);
    keywords = picked.map((keyword) => ({
      keyword,
      volume:
        candidates.find((candidate) => candidate.keyword === keyword)?.volume ??
        null,
    }));
  }

  calls++;
  const competitors = await client.labs.serpCompetitors({
    keywords: keywords.map((k) => k.keyword),
    locationCode: input.locationCode,
    languageCode: input.languageCode,
    limit: 30,
  });

  // Best position per keyword for each root, subdomains folded in.
  const merged = new Map<string, Positions>();
  for (const item of competitors) {
    if (!item.domain) continue;
    const root = rootDomain(item.domain);
    const byKeyword = record(item.keywords_positions);
    const current = merged.get(root) ?? keywords.map(() => null);
    merged.set(
      root,
      keywords.map(({ keyword }, index) => {
        const ranks = (
          Array.isArray(byKeyword[keyword]) ? byKeyword[keyword] : []
        )
          .map(num)
          .filter((rank): rank is number => rank !== null);
        const best = ranks.length ? Math.min(...ranks) : null;
        const prev = current[index];
        if (best === null) return prev;
        return prev === null ? best : Math.min(prev, best);
      }),
    );
  }

  const you = merged.get(input.site) ?? keywords.map(() => null);
  const toRow = (root: string, positions: Positions): RivalRow => {
    const ranked = positions.filter((p): p is number => p !== null);
    return {
      root,
      kind: kindOf(root),
      beats: positions.filter(
        (p, i) => p !== null && (you[i] === null || p < (you[i] ?? 0)),
      ).length,
      ranked: ranked.length,
      avg: ranked.length
        ? Math.round((ranked.reduce((a, b) => a + b, 0) / ranked.length) * 10) /
          10
        : null,
      positions,
    };
  };
  const rows = sort(
    [...merged]
      .filter(([root]) => root !== input.site)
      .map(([root, positions]) => toRow(root, positions)),
    (a, b) => b.beats - a.beats || (a.avg ?? 999) - (b.avg ?? 999),
  );

  // Named competitors come first; the remaining slots go to businesses (not
  // directories or platforms) that are ahead somewhere, like-for-like ones
  // preferred when a model can judge that.
  const picks = [
    ...new Set(input.competitors.map(rootDomain).filter(Boolean)),
  ].filter((root) => root !== input.site);
  const open = MAX_RIVALS - picks.length;
  if (open > 0) {
    const candidates = rows.filter(
      (row) => row.kind === "web" && row.beats > 0 && !picks.includes(row.root),
    );
    picks.push(
      ...(await pickRivals(
        candidates,
        open,
        { ...input, keywords: keywords.map((k) => k.keyword) },
        customer,
      )),
    );
  }
  if (!picks.length)
    throw new AppError(
      "VALIDATION_ERROR",
      "Nijedan poslovni sajt ne prestiže ovaj sajt na ovim ključnim rečima. Unesite konkurente ili šire ključne reči.",
    );
  const rivals = picks.slice(0, MAX_RIVALS).map(
    (root) =>
      rows.find((row) => row.root === root) ??
      toRow(
        root,
        keywords.map(() => null),
      ),
  );
  return {
    primary: keywords[0].keyword,
    matrix: {
      keywords,
      you,
      rivals,
      others: rows
        .filter((row) => !picks.includes(row.root) && row.beats > 0)
        .slice(0, 10),
    },
    calls,
  };
}

/** Collects `references[].domain` anywhere inside an AI overview item. */
function overviewDomains(value: unknown, out: Set<string>) {
  if (Array.isArray(value)) {
    for (const entry of value) overviewDomains(entry, out);
    return;
  }
  const obj = record(value);
  if (Array.isArray(obj.references))
    for (const ref of obj.references) {
      const domain = str(record(ref).domain);
      if (domain) out.add(rootDomain(domain));
    }
  for (const child of Object.values(obj))
    if (child && typeof child === "object") overviewDomains(child, out);
}

/** Step 2: the live results page and the page each site ranks with. */
export async function readSerp(
  input: AnalysisInput,
  rivals: RivalsState,
  customer: BillingCustomerContext,
): Promise<SerpState> {
  const client = createDataforseoClient(customer);
  const { primary, matrix } = rivals;
  const roots = [input.site, ...matrix.rivals.map((r) => r.root)];
  const gate = paidGate(3);
  const [serp, ...ranked] = await Promise.allSettled([
    gate(() =>
      client.serp.live({
        keyword: primary,
        locationCode: input.locationCode,
        languageCode: input.languageCode,
        depth: 20,
      }),
    ),
    ...roots.map((root) =>
      gate(() =>
        client.domain.rankedKeywords({
          target: root,
          locationCode: input.locationCode,
          languageCode: input.languageCode,
          limit: 1,
          filters: [["keyword_data.keyword", "=", primary]],
        }),
      ),
    ),
  ]);
  if (serp.status === "rejected") throw serp.reason;

  const rows: SerpRow[] = [];
  const features = new Set<string>();
  const aiOverview = new Set<string>();
  const localPack: LocalPackEntry[] = [];
  for (const item of serp.value) {
    if (item.type === "organic") {
      // No domain: a google.com/goto result whose breadcrumb names no site.
      if (!item.url || !item.domain || item.rank_group == null) continue;
      const root = rootDomain(item.domain);
      const kind = kindOf(root);
      // A google.com/goto link hides the page: link the site, and read the
      // breadcrumb ("https://jysk.rs › Spavaća soba › Dušeci") as its path.
      const wrapped = rootOfUrl(item.url) !== root;
      const url = wrapped ? `https://${item.domain}/` : item.url;
      const crumbs = (item.breadcrumb ?? "").split("›").slice(1);
      const pagePath = wrapped
        ? `${url}${crumbs.map((c) => c.trim()).join("/")}`
        : url;
      rows.push({
        position: item.rank_group,
        url,
        root,
        kind,
        title: item.title ?? null,
        pageType: guessPageType(pagePath, kind, item.title ?? ""),
      });
      continue;
    }
    features.add(item.type);
    if (item.type === "ai_overview") overviewDomains(item, aiOverview);
    if (item.type === "local_pack") {
      const rating = record(item.rating);
      localPack.push({
        title: item.title ?? "",
        city: null,
        rating: num(rating.value),
        reviews: num(rating.votes_count),
      });
    }
  }
  rows.sort((a, b) => a.position - b.position);

  const primaryIndex = matrix.keywords.findIndex((k) => k.keyword === primary);
  const sites: TargetSite[] = roots.map((root, index) => {
    const result = ranked[index];
    const serpItem =
      result.status === "fulfilled"
        ? record(result.value.items[0]?.ranked_serp_element?.serp_item)
        : {};
    const live = rows.find((row) => row.root === root);
    const url = str(serpItem.url) ?? live?.url ?? `https://${root}/`;
    const labs = index === 0 ? matrix.you : matrix.rivals[index - 1].positions;
    return {
      role: index === 0 ? "you" : "rival",
      root,
      brand: index === 0 ? input.brand : root.split(".")[0],
      url,
      position: num(serpItem.rank_group) ?? labs[primaryIndex] ?? null,
      livePosition: live?.position ?? null,
      pageType: live?.pageType ?? guessPageType(url, "web"),
    };
  });

  return {
    rows,
    features: [...features],
    aiOverviewRefs: [...aiOverview],
    localPack,
    sites,
    calls: 1 + roots.length,
  };
}
