import { dataforseoPost } from "@/server/lib/dataforseo/core";
import {
  assertOk,
  buildTaskBilling,
  type DataforseoApiResponse,
  type DataforseoItemsTask,
} from "@/server/lib/dataforseo/envelope";

// Endpoints only this fork's competitor analysis calls. Kept out of upstream's
// business.ts and backlinks.ts so those files merge cleanly on the next sync.
// Items stay untyped records: the analysis reads a handful of fields from each
// and treats anything missing as "not collected".

type Item = Record<string, unknown>;

type ItemsPage = { items: Item[]; totalCount: number | null };

async function postItems(path: string, body: Record<string, unknown>) {
  const response = await dataforseoPost<DataforseoItemsTask<Item>>(path, [
    body,
  ]);
  const task = assertOk(response, { treatNoResultsAsEmpty: true });
  return {
    data: {
      items: task.result?.[0]?.items ?? [],
      totalCount: task.result?.[0]?.total_count ?? null,
    },
    billing: buildTaskBilling(task),
  } satisfies DataforseoApiResponse<ItemsPage>;
}

/** Google Business listings whose website is one of `domains`. No location: the domain is the match. */
export function fetchBusinessListingsByDomain(input: {
  domains: string[];
  limit: number;
}) {
  return postItems("/v3/business_data/business_listings/search/live", {
    filters: ["domain", "in", input.domains],
    order_by: ["rating.votes_count,desc"],
    limit: input.limit,
  });
}

/** Referring domains that link to every target and to none of `excludeTargets`. */
export function fetchDomainIntersection(input: {
  targets: string[];
  excludeTargets: string[];
  limit: number;
}) {
  return postItems("/v3/backlinks/domain_intersection/live", {
    targets: Object.fromEntries(
      input.targets.map((target, index) => [String(index + 1), target]),
    ),
    exclude_targets: input.excludeTargets,
    order_by: ["1.rank,desc"],
    limit: input.limit,
  });
}

/** Whois rows (creation date) for a list of domains. */
export function fetchWhoisOverview(input: { domains: string[] }) {
  return postItems("/v3/domain_analytics/whois/overview/live", {
    filters: ["domain", "in", input.domains],
    limit: input.domains.length,
  });
}
