// Ported from the REA SEO skill (github.com/NicoSKOOL/rea-seo)
// Scores every check as a difference between you and the rivals, never a cause.

import type {
  OnPage,
  SiteTeardown,
  Teardown,
} from "@/server/features/competitor-analysis/types";

export type Better = "high" | "low" | "yes" | null;
export type ValueKind = "num" | "r1" | "pct" | "bool" | "chars" | "ms" | "cls";
export type Value = number | boolean | null;
/** all = every rival is ahead, most = more than half, lead = you beat all,
 * thin = too few rivals had data to say, ctx = context only. */
export type Status = "all" | "most" | "some" | "lead" | "even" | "ctx" | "thin";

export type CheckRow = {
  key: string;
  label: string;
  you: Value;
  rivals: Value[];
  kind: ValueKind;
  better: Better;
  status: Status;
  ahead: number;
  compared: number;
};

export type Area = {
  key: string;
  name: string;
  sub: string;
  rows: CheckRow[];
  gaps: number;
  leads: number;
};

type Getter = (s: SiteTeardown) => Value;
type Check = [
  key: string,
  label: string,
  get: Getter,
  better: Better,
  kind: ValueKind,
];

type PageData = Exclude<OnPage, { error: string }>;

const op =
  (get: (o: PageData) => Value): Getter =>
  (s) =>
    "error" in s.onpage ? null : get(s.onpage);

function domainAge(s: SiteTeardown): number | null {
  const created = s.metrics.created;
  if (!created) return null;
  const ms = Date.now() - Date.parse(created.slice(0, 10));
  if (Number.isNaN(ms)) return null;
  return Math.round((ms / 86_400_000 / 365.25) * 10) / 10;
}

function dofollowShare(s: SiteTeardown): number | null {
  const rd = s.metrics.referringDomains;
  const nofollow = s.metrics.referringDomainsNofollow;
  if (!rd || nofollow === null) return null;
  return Math.round((1 - nofollow / rd) * 100) / 100;
}

function categories(s: SiteTeardown): number | null {
  const gbp = s.metrics.gbp;
  if (gbp?.category == null || gbp.extraCategories === null) return null;
  return 1 + gbp.extraCategories;
}

const AREAS: [key: string, name: string, sub: string, rows: Check[]][] = [
  [
    "gbp",
    "Google Business profil",
    "Šta Google prikazuje na mapi",
    [
      [
        "reviews",
        "Google recenzije",
        (s) => s.metrics.gbp?.reviews ?? null,
        "high",
        "num",
      ],
      [
        "rating",
        "Google ocena",
        (s) => s.metrics.gbp?.rating ?? null,
        "high",
        "r1",
      ],
      ["cats", "Kategorije profila", categories, "high", "num"],
      [
        "photos",
        "Fotografije na profilu",
        (s) => s.metrics.gbp?.photos ?? null,
        "high",
        "num",
      ],
      [
        "services",
        "Navedene usluge",
        (s) => s.metrics.gbp?.services ?? null,
        "high",
        "num",
      ],
      ["pack", "Na mapi za glavnu ključnu reč", (s) => s.inPack, "yes", "bool"],
    ],
  ],
  [
    "backlinks",
    "Autoritet i brend",
    "Ko preporučuje sajt i ko ga traži po imenu",
    [
      [
        "rd",
        "Domeni koji linkuju (sajt)",
        (s) => s.metrics.referringDomains,
        "high",
        "num",
      ],
      [
        "rank",
        "Rang domena (DataForSEO, 0 do 100)",
        (s) => s.metrics.rank,
        "high",
        "num",
      ],
      [
        "page_rd",
        "Domeni koji linkuju (stranica koja se rangira)",
        (s) => s.metrics.pageReferringDomains,
        "high",
        "num",
      ],
      [
        "brand",
        "Pretrage brenda mesečno",
        (s) => s.metrics.brandVolume,
        "high",
        "num",
      ],
      ["age", "Starost domena (godine)", domainAge, "high", "num"],
      ["dofollow", "Udeo dofollow linkova", dofollowShare, "high", "pct"],
      ["spam", "Spam ocena linkova", (s) => s.metrics.spamScore, "low", "num"],
      [
        "etv",
        "Procenjene organske posete mesečno",
        (s) => s.metrics.etv,
        null,
        "num",
      ],
    ],
  ],
  [
    "onpage",
    "On-page SEO",
    "Šta Google čita u HTML-u stranice koja se rangira",
    [
      [
        "title",
        "Title sadrži ključnu reč, 30 do 65 znakova",
        op(
          (o) =>
            Boolean(o.titleHasTerms) && o.titleLen >= 30 && o.titleLen <= 65,
        ),
        "yes",
        "bool",
      ],
      [
        "meta",
        "Dužina meta opisa",
        op((o) => o.metaDescriptionLen),
        "high",
        "chars",
      ],
      [
        "canon",
        "Canonical na samu sebe",
        op((o) => o.canonicalSelf),
        "yes",
        "bool",
      ],
      ["h1", "Tačno jedan H1", op((o) => o.h1Count === 1), "yes", "bool"],
      [
        "schema",
        "Tipovi schema oznaka na stranici",
        op((o) => o.schemaTypes.length),
        "high",
        "num",
      ],
      ["faq", "FAQ schema", op((o) => o.hasFaqSchema), "yes", "bool"],
      [
        "alt",
        "Slike sa alt tekstom",
        op((o) => (o.images ? o.imagesWithAlt / o.images : null)),
        "high",
        "pct",
      ],
    ],
  ],
  [
    "content",
    "Sadržaj",
    "Šta piše na stranici koja se rangira",
    [
      ["words", "Reči u HTML-u", op((o) => o.rawWords), null, "num"],
      [
        "headings",
        "Naslovi (H1 do H4)",
        op((o) => o.headings.length),
        "high",
        "num",
      ],
      [
        "mentions",
        "Pojmovi iz ključne reči u tekstu",
        op((o) => o.termMentions),
        "high",
        "num",
      ],
      [
        "internal",
        "Interni linkovi na stranici",
        op((o) => o.internalUnique),
        "high",
        "num",
      ],
    ],
  ],
  [
    "structure",
    "Stranice i struktura",
    "Kako je sajt organizovan",
    [
      [
        "urls",
        "Stranice u sitemapi",
        (s) => s.sitemapUrls || null,
        "high",
        "num",
      ],
      ["depth", "Dubina (folderi u URL-u)", (s) => s.pageDepth, null, "num"],
      ["home", "Link sa naslovne", (s) => s.pageLinkedFromHome, "yes", "bool"],
    ],
  ],
  [
    "agentic",
    "AI pretraga / GEO",
    "Da li AI botovi i AI odgovori mogu da ga koriste",
    [
      [
        "bots",
        "Dozvoljeni AI botovi (od 9)",
        (s) => (s.bots ? Object.values(s.bots).filter(Boolean).length : null),
        "high",
        "num",
      ],
      ["llms", "llms.txt fajl", (s) => s.llmsTxt, "yes", "bool"],
      [
        "aio",
        "Pominjanja u Google AI odgovorima",
        (s) => s.metrics.llmMentions,
        "high",
        "num",
      ],
      [
        "gpt",
        "Naveden u ChatGPT odgovoru",
        (s) => s.metrics.gptMentioned,
        "yes",
        "bool",
      ],
    ],
  ],
  [
    "speed",
    "Brzina",
    "Lighthouse test stranice koja se rangira",
    [
      [
        "perf",
        "Lighthouse ocena brzine",
        (s) => s.metrics.performance,
        "high",
        "num",
      ],
      ["lcp", "Najveći prikaz (LCP)", (s) => s.metrics.lcpMs, "low", "ms"],
      ["cls", "Pomeranje rasporeda (CLS)", (s) => s.metrics.cls, "low", "cls"],
    ],
  ],
];

/** Is a clearly better than b? Numbers within 5% of each other count as level. */
function isAhead(a: Value, b: Value, better: Better): boolean {
  if (better === "yes") return Boolean(a) && !b;
  const x = Number(a);
  const y = Number(b);
  if (Math.abs(x - y) <= 0.05 * Math.max(Math.abs(x), Math.abs(y)))
    return false;
  return better === "high" ? x > y : x < y;
}

export function status(
  you: Value,
  rivals: Value[],
  better: Better,
): { status: Status; ahead: number; compared: number } {
  const vals = rivals.filter((r) => r !== null);
  if (better === null || you === null || vals.length === 0)
    return { status: "ctx", ahead: 0, compared: 0 };
  const behind = vals.filter((r) => isAhead(r, you, better)).length;
  const wins = vals.filter((r) => isAhead(you, r, better)).length;
  const n = vals.length;
  const result = (s: Status) => ({ status: s, ahead: behind, compared: n });
  if (n < 2 && rivals.length > 1) return result("thin");
  if (behind === n) return result("all");
  if (behind * 2 > n) return result("most");
  if (wins === n) return result("lead");
  return result(behind ? "some" : "even");
}

export function scoreTeardown(td: Teardown): Area[] {
  const [you, ...rivals] = td.sites;
  return AREAS.map(([key, name, sub, checks]) => {
    const rows = checks.map(([k, label, get, better, kind]): CheckRow => {
      const y = get(you);
      const rs = rivals.map(get);
      return {
        key: k,
        label,
        you: y,
        rivals: rs,
        kind,
        better,
        ...status(y, rs, better),
      };
    });
    return {
      key,
      name,
      sub,
      rows,
      gaps: rows.filter((r) => r.status === "all" || r.status === "most")
        .length,
      leads: rows.filter((r) => r.status === "lead").length,
    };
  });
}
