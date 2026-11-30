import type { PageType, SiteKind } from "./domains";

// The state the workflow carries from step to step. Every value is plain JSON:
// the workflow engine persists each step's result.

export type AnalysisInput = {
  site: string;
  brand: string;
  /** Up to 3 rival domains; the rest are chosen automatically. */
  competitors: string[];
  /** Up to 10 keywords, the first is the primary; empty means automatic. */
  keywords: string[];
  locationCode: number;
  languageCode: string;
};

type Keyword = { keyword: string; volume: number | null };

/** One position per keyword, in keyword order; null where it does not rank. */
export type Positions = (number | null)[];

export type RivalRow = {
  root: string;
  kind: SiteKind;
  /** Keywords where this domain ranks ahead of the site. */
  beats: number;
  ranked: number;
  avg: number | null;
  positions: Positions;
};

export type Matrix = {
  keywords: Keyword[];
  you: Positions;
  rivals: RivalRow[];
  others: RivalRow[];
};

export type RivalsState = {
  primary: string;
  matrix: Matrix;
  calls: number;
};

export type SerpRow = {
  position: number;
  url: string;
  root: string;
  kind: SiteKind;
  title: string | null;
  pageType: PageType;
};

export type LocalPackEntry = {
  title: string;
  city: string | null;
  rating: number | null;
  reviews: number | null;
};

export type TargetSite = {
  role: "you" | "rival";
  root: string;
  brand: string;
  /** The page that ranks for the primary keyword (the homepage if unknown). */
  url: string;
  position: number | null;
  livePosition: number | null;
  pageType: PageType;
};

export type SerpState = {
  rows: SerpRow[];
  features: string[];
  aiOverviewRefs: string[];
  localPack: LocalPackEntry[];
  sites: TargetSite[];
  calls: number;
};

export type Gbp = {
  name: string | null;
  city: string | null;
  category: string | null;
  extraCategories: number | null;
  rating: number | null;
  reviews: number | null;
  photos: number | null;
  services: number | null;
  updated: string | null;
};

/** Paid metrics per site root. Null wherever a call failed or had no data. */
export type SiteMetrics = {
  rank: number | null;
  referringDomains: number | null;
  referringDomainsNofollow: number | null;
  spamScore: number | null;
  pageReferringDomains: number | null;
  etv: number | null;
  performance: number | null;
  lcpMs: number | null;
  cls: number | null;
  created: string | null;
  brandVolume: number | null;
  llmMentions: number | null;
  gbp: Gbp | null;
  gptMentioned: boolean | null;
};

export type MetricsState = {
  sites: Record<string, SiteMetrics>;
  linkGap: {
    total: number | null;
    items: { domain: string; rank: number | null; spam: number | null }[];
  };
  chatgptSources: string[];
  /** Calls that failed, by name, for the report footnote. */
  missing: string[];
  calls: number;
};

export type Heading = [level: number, text: string];

export type OnPage =
  | { error: string }
  | {
      title: string;
      titleLen: number;
      titleHasTerms: number;
      metaDescriptionLen: number;
      canonicalSelf: boolean;
      h1Count: number;
      headings: Heading[];
      schemaTypes: string[];
      hasFaqSchema: boolean;
      internalUnique: number;
      images: number;
      imagesWithAlt: number;
      rawWords: number;
      termMentions: number;
    };

export type LiveChecks = {
  onpage: OnPage;
  /** AI bot name -> allowed, or null when robots.txt could not be read. */
  bots: Record<string, boolean> | null;
  llmsTxt: boolean | null;
  sitemapUrls: number | null;
  pageDepth: number;
  pageLinkedFromHome: boolean | null;
};

/** Everything the scorer and the renderer read, one entry per compared site. */
export type SiteTeardown = TargetSite &
  LiveChecks & {
    metrics: SiteMetrics;
    inAiOverview: boolean;
    inPack: boolean;
  };

export type Teardown = {
  site: string;
  brand: string;
  keyword: string;
  matrix: Matrix;
  serp: Omit<SerpState, "sites" | "calls">;
  sites: SiteTeardown[];
  linkGap: MetricsState["linkGap"];
  chatgptSources: string[];
  sharedTopics: string[];
  missing: string[];
  calls: number;
};

export type PlanMove = {
  tag: "week" | "time" | "keep" | "dont";
  title: string;
  body: string;
  evidence: string;
  steps: string[];
  doneWhen: string;
  watch: string;
  baseline: string;
};

export type Plan = {
  headline: string;
  dek: string;
  rivalNote: string;
  intentNote: string;
  moves: PlanMove[];
};
