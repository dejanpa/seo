/* eslint-disable max-lines -- one page, one builder per section; splitting it would scatter the slots */
import { sortBy } from "remeda";
import type {
  PageType,
  SiteKind,
} from "@/server/features/competitor-analysis/domains";
import type {
  PlanMove,
  Plan,
  Teardown,
} from "@/server/features/competitor-analysis/types";
import {
  status,
  type Area,
  type CheckRow,
  type Status,
  type Value,
  type ValueKind,
} from "./score";
import { PRODUCT_NAME } from "@/shared/brand";
import { REPORT_TEMPLATE } from "./template";

const LETTERS = "ABC";

// Display names only; the stored page types and kinds stay in English.
const PAGE_TYPE_SR: Record<PageType, string> = {
  homepage: "naslovna",
  "location page": "stranica lokacije",
  "service page": "usluga / kategorija",
  "directory listing": "direktorijum",
  "list article": "članak sa listom",
  article: "članak",
  "tool / rates": "alat / cene",
  "forum / social": "forum / mreže",
  video: "video",
  other: "ostalo",
};
const KIND_SR: Record<SiteKind, string> = {
  web: "firma",
  video: "video",
  forum: "forum",
  platform: "platforma",
  directory: "direktorijum",
  institution: "institucija",
};
const FEATURE_SR: Record<string, string> = {
  ai_overview: "AI pregled",
  images: "slike",
  related_searches: "srodne pretrage",
  local_pack: "mapa",
  people_also_ask: "ljudi takođe pitaju",
  featured_snippet: "istaknuti isečak",
  video: "video",
  shopping: "kupovina",
  top_stories: "vesti",
  knowledge_graph: "panel znanja",
};
const MONTHS_SR = [
  "jan",
  "feb",
  "mar",
  "apr",
  "maj",
  "jun",
  "jul",
  "avg",
  "sep",
  "okt",
  "nov",
  "dec",
];
const MOVE_TAG: Record<PlanMove["tag"], string> = {
  week: "Uradi ove nedelje",
  time: "Traje duže",
  dont: "Ne kopiraj",
  keep: "Nastavi ovako",
};
const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#x27;",
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

const comma = (s: string) => s.replace(".", ",");

/** Serbian number formatting: decimal comma, thousands dot, K and M. */
function fmt(v: Value | undefined, kind: ValueKind): string {
  if (v === null || v === undefined) return "n/p";
  if (kind === "bool") return v ? "Da" : "Ne";
  const x = Number(v);
  if (kind === "pct") return `${(x * 100).toFixed(0)}%`;
  if (kind === "ms") return `${comma((x / 1000).toFixed(1))}s`;
  if (kind === "cls") return comma(x.toFixed(2));
  if (kind === "r1") return comma(x.toFixed(1));
  if (kind === "chars") return `${x} zn.`;
  if (x >= 1e6) return `${comma((x / 1e6).toFixed(1))}M`;
  if (x >= 10000) return `${(x / 1000).toFixed(0)}K`;
  if (x >= 1000) return `${comma((x / 1000).toFixed(1).replace(/\.0$/, ""))}K`;
  if (x < 10 && !Number.isInteger(x)) return comma(x.toFixed(1));
  return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function pt(t: PageType | "" | undefined): string {
  return t ? PAGE_TYPE_SR[t] : "stranica";
}

const tagOf = (i: number) => (i === 0 ? "Ti" : LETTERS[i - 1]);

function dateSr(d: Date): string {
  return `${d.getDate()}. ${MONTHS_SR[d.getMonth()]} ${d.getFullYear()}.`;
}

/** DataForSEO listings are a stored copy, not live Google: say how old. */
function dataAge(updated: string | null | undefined, now: Date): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(updated ?? "");
  if (!m) return '<p class="dim">datum podataka nepoznat</p>';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today - Date.UTC(y, mo - 1, d)) / 86_400_000);
  return `<p class="dim">podaci od ${d}. ${MONTHS_SR[mo - 1]} ${y}. (pre ${days} dana)</p>`;
}

function chipText(st: Status, b: number, n: number): string {
  return {
    all: `Svi (${n}) ispred`,
    most: `${b} od ${n} ispred`,
    some: `${b} od ${n} ispred`,
    lead: "Ti vodiš",
    even: "Izjednačeno",
    ctx: "Kontekst",
    thin: `Provereno: ${n}`,
  }[st];
}

function rowVals(r: CheckRow): string {
  return [
    `Ti ${fmt(r.you, r.kind)}`,
    ...r.rivals.map((v, i) => `${LETTERS[i]} ${fmt(v, r.kind)}`),
  ].join(" · ");
}

function areaHtml(a: Area, n: number): string {
  const rows = a.rows.map((r) => {
    let cells = `<div class="val v-y">${escapeHtml(fmt(r.you, r.kind))}</div>`;
    for (const v of r.rivals) {
      const win =
        r.better !== null &&
        r.you !== null &&
        v !== null &&
        status(r.you, [v], r.better).ahead === 1;
      cells += `<div class="val${win ? " v-r" : ""}">${escapeHtml(fmt(v, r.kind))}</div>`;
    }
    return (
      `<div class="row st-${r.status}"><div class="lab">${escapeHtml(r.label)}</div>${cells}` +
      `<div class="chip c-${r.status}">${chipText(r.status, r.ahead, r.compared)}</div></div>`
    );
  });
  const heads =
    '<div class="val v-y">Ti</div>' +
    Array.from(
      { length: n },
      (_, i) => `<div class="val">${LETTERS[i]}</div>`,
    ).join("");
  return `<section class="area" id="${a.key}">
 <header><div><h3>${escapeHtml(a.name)}</h3><p>${escapeHtml(a.sub)}</p></div>
 <div class="tally"><span class="t-r">${a.gaps}</span> zaostaješ <em>/</em> <span class="t-y">${a.leads}</span> vodiš</div></header>
 <div class="scroll"><div class="tbl" style="--n:${n + 1}">
 <div class="row head"><div></div>${heads}<div></div></div>${rows.join("")}</div></div>
</section>`;
}

function moveHtml(m: PlanMove, i: number): string {
  const steps = m.steps
    .map(
      (x, j) =>
        `<li><label><input type="checkbox" id="st-${i}-${j}" data-k="${i}-${j}"><span>${escapeHtml(x)}</span></label></li>`,
    )
    .join("");
  let meta = "";
  if (m.doneWhen)
    meta += `<div><b>Gotovo kada</b>${escapeHtml(m.doneWhen)}</div>`;
  if (m.watch)
    meta += `<div><b>Broj koji pratiš</b>${escapeHtml(m.watch)}: danas ${escapeHtml(m.baseline)}</div>`;
  if (m.evidence) meta += `<div><b>Dokaz</b>${escapeHtml(m.evidence)}</div>`;
  return `<li class="mv t-${escapeHtml(m.tag)}"><span class="n">${String(i + 1).padStart(2, "0")}</span>
 <div><span class="tag">${MOVE_TAG[m.tag]}</span><h4>${escapeHtml(m.title)}</h4><p>${escapeHtml(m.body)}</p>
 ${steps ? `<ul class="steps">${steps}</ul>` : ""}${meta ? `<div class="meta">${meta}</div>` : ""}</div></li>`;
}

export function renderReport(
  td: Teardown,
  areas: Area[],
  plan: Plan | null,
  { now, locationLabel }: { now: Date; locationLabel: string },
): string {
  const [you, ...rivals] = td.sites;
  const n = rivals.length;
  const mx = td.matrix;
  const kws = mx.keywords;
  const nk = kws.length;
  const allRows = areas.flatMap((a) => a.rows);
  const by = (st: Status) => allRows.filter((r) => r.status === st);
  const E = escapeHtml;

  // hero tiles
  const ypos = mx.you;
  const top10 = ypos.filter((p) => p !== null && p <= 10).length;
  const main = mx.rivals[0];
  const tiles: [string, string][] = [
    [String(nk), "proverenih ključnih reči"],
    [`${top10} od ${nk}`, "gde si u prvih 10"],
    [`${main.beats} od ${nk}`, `gde je ${main.root} ispred tebe`],
    [String(by("all").length), `provera gde su svi konkurenti (${n}) ispred`],
    [String(by("lead").length), `provera gde si ispred svih (${n})`],
  ];
  const tilesHtml = tiles
    .map(
      ([a, b]) => `<div class="tile"><b>${E(a)}</b><span>${E(b)}</span></div>`,
    )
    .join("");

  // leaderboard + matrix
  const leaders = rivals
    .map((s, i) => {
      const r = mx.rivals[i];
      return (
        `<div class="lead"><span class="badge">${LETTERS[i]}</span><div><h4>${E(s.brand)}</h4>` +
        `<div class="url">${E(r.root)}</div></div>` +
        `<div class="big">${r.beats}<small> od ${nk}</small></div>` +
        `<p>ključnih reči ispred tebe · prosečna pozicija ${fmt(r.avg, "num")} · ` +
        `${fmt(s.metrics.etv, "num")} procenjenih poseta mesečno</p></div>`
      );
    })
    .join("");
  const mrows = kws
    .map((k, i) => {
      const yp = ypos[i];
      let cells = `<div class="val v-y${yp && yp <= 3 ? " top" : ""}">${yp || "–"}</div>`;
      for (const r of mx.rivals) {
        const rp = r.positions[i];
        const ahead = rp !== null && (yp === null || rp < yp);
        cells += `<div class="val${ahead ? " ahead" : ""}">${rp || "–"}</div>`;
      }
      const prim =
        k.keyword === td.keyword ? ' <i class="prim">glavna</i>' : "";
      return (
        `<div class="row"><div class="lab">${E(k.keyword)}${prim}</div>` +
        `<div class="val dim">${k.volume ? fmt(k.volume, "num") : "–"}</div>${cells}</div>`
      );
    })
    .join("");
  const mhead =
    '<div class="row head"><div>Ključna reč</div><div class="val">Pretrage</div><div class="val v-y">Ti</div>' +
    Array.from(
      { length: n },
      (_, i) => `<div class="val">${LETTERS[i]}</div>`,
    ).join("") +
    "</div>";
  const others = mx.others
    .map(
      (o) =>
        `<span>${E(o.root)} <b>${o.beats}</b> <em>${E(KIND_SR[o.kind])}</em></span>`,
    )
    .join("");

  // what Google shows
  const rivalRoots = new Set(rivals.map((s) => s.root));
  const rows = td.serp.rows;
  const srows = rows
    .map((x) => {
      const cls =
        x.root === you.root ? "s-y" : rivalRoots.has(x.root) ? "s-r" : "";
      return (
        `<li class="${cls}"><span class="pos">${x.position}</span>` +
        `<span class="dom"><b>${E(x.root)}</b><small>${E(x.title ?? "")}</small></span>` +
        `<span class="type">${E(pt(x.pageType))}</span></li>`
      );
    })
    .join("");
  const counts = new Map<PageType, number>();
  for (const x of rows)
    counts.set(x.pageType, (counts.get(x.pageType) ?? 0) + 1);
  const typeCounts = sortBy([...counts], [([, c]) => c, "desc"]);
  const tot = rows.length || 1;
  const tbars = typeCounts
    .map(
      ([t, c]) =>
        `<li><span>${E(pt(t))}</span><i style="width:${((c / tot) * 100).toFixed(0)}%"></i><b>${c}</b></li>`,
    )
    .join("");
  const biz = rows.filter(
    (x) =>
      x.kind === "web" &&
      (x.pageType === "homepage" ||
        x.pageType === "location page" ||
        x.pageType === "service page"),
  ).length;
  const [topType, topCount] = typeCounts[0] ?? ["", 0];
  const facts =
    `${topCount} od ${rows.length} rezultata na prvoj strani: ${pt(topType)}. ` +
    `${biz} od ${rows.length} su sopstvene stranice pojedinačnih firmi. ` +
    `Tvoja stranica koja se rangira: ${pt(you.pageType)}` +
    rivals.map((s, i) => `; ${LETTERS[i]}: ${pt(s.pageType)}`).join("") +
    ".";
  const feats =
    td.serp.features
      .map((f) => `<span>${E(FEATURE_SR[f] ?? f.replaceAll("_", " "))}</span>`)
      .join("") || "<span>ništa</span>";

  // map pack + GBP
  const names = new Map<string, string>();
  td.sites.forEach((s, i) =>
    names.set((s.metrics.gbp?.name || s.brand || "").toLowerCase(), tagOf(i)),
  );
  const pack =
    td.serp.localPack
      .map((p, i) => {
        const t = p.title.toLowerCase();
        const who =
          [...names].find(
            ([k]) => k && (t.includes(k) || k.includes(t)),
          )?.[1] ?? "";
        return (
          `<li class="${who === "Ti" ? "s-y" : who ? "s-r" : ""}"><span class="pos">${i + 1}</span>` +
          `<span class="dom"><b>${E(p.title)}</b><small>${E(p.city ?? "")}</small></span>` +
          `<span class="m">${fmt(p.rating, "r1")} ★ <em>${fmt(p.reviews, "num")} recenzija</em></span></li>`
        );
      })
      .join("") ||
    '<li><span class="dom"><small>Na ovoj stranici rezultata nema mape.</small></span></li>';
  const inPack = td.sites.flatMap((s, i) => (s.inPack ? [tagOf(i)] : []));
  const packFact = inPack.length
    ? `Na ovoj mapi: ${inPack.join(", ")}.`
    : td.serp.localPack.length
      ? "Ni ti ni bilo koji od upoređenih konkurenata niste na ovoj mapi."
      : "";
  const gbp = td.sites
    .map((s, i) => {
      const b = s.metrics.gbp;
      const body =
        !b || (b.rating === null && b.reviews === null)
          ? '<p class="none">Podaci o profilu nisu prikupljeni</p>'
          : `<div class="stars">${fmt(b.rating, "r1")}<small> ★</small></div>` +
            `<div class="rev">${fmt(b.reviews, "num")} recenzija</div>` +
            `<p>${E(b.category ?? "")}${b.city ? ` · ${E(b.city)}` : ""}</p>` +
            `<p class="dim">${fmt(b.photos, "num")} fotografija · ${fmt(b.services, "num")} usluga` +
            `${s.inPack ? " · na mapi" : ""}</p>${dataAge(b.updated, now)}`;
      return (
        `<div class="gcard ${i === 0 ? "gy" : ""}"><span class="badge">${tagOf(i)}</span>` +
        `<h4>${E(b?.name || s.brand)}</h4>${body}</div>`
      );
    })
    .join("");

  // evidence
  const ev = (items: CheckRow[], empty: string) =>
    items
      .map((r) => `<li><b>${E(r.label)}</b><span>${E(rowVals(r))}</span></li>`)
      .join("") || `<li><span>${empty}</span></li>`;

  // links + AI
  const gapItems =
    td.linkGap.items
      .slice(0, 12)
      .map(
        (i) =>
          `<li><span>${E(i.domain)}</span><em>${i.spam ? `spam ${i.spam}` : "čist"}</em></li>`,
      )
      .join("") || "<li><span>nijedan nije pronađen</span></li>";
  const mentions = td.sites.map(
    (s, i) => [tagOf(i), s.root, s.metrics.llmMentions] as const,
  );
  const maxMentions = Math.max(...mentions.map(([, , m]) => m || 0)) || 1;
  const aio = mentions
    .map(
      ([t, r, m]) =>
        `<li class="${t === "Ti" ? "s-y" : ""}"><span>${t} · ${E(r)}</span>` +
        `<i style="width:${Math.max(1, Math.sqrt((m || 0) / maxMentions) * 100).toFixed(0)}%"></i><b>${fmt(m, "num")}</b></li>`,
    )
    .join("");
  const named = td.sites.flatMap((s, i) =>
    s.metrics.gptMentioned ? [tagOf(i)] : [],
  );
  const gptLine = td.chatgptSources.length
    ? `ChatGPT odgovor za „${td.keyword}” citira: ${td.chatgptSources.slice(0, 8).join(", ")}. ` +
      (named.length
        ? `Navedeni u odgovoru: ${named.join(", ")}.`
        : "Nijedan od četiri sajta nije naveden.")
    : "ChatGPT: nije provereno";

  // plan
  const moves = plan?.moves ?? [];
  const movesHtml = moves.map(moveHtml).join("");

  const rep: Record<string, string> = {
    PRODUCT: E(PRODUCT_NAME),
    TITLE: E(`Zašto konkurencija prestiže ${you.root}`),
    SITE: E(you.root),
    BRAND: E(td.brand || you.root),
    KW: E(td.keyword),
    LOC: E(locationLabel),
    DATE: dateSr(now),
    COST: td.calls ? `DataForSEO, poziva: ${td.calls}` : "DataForSEO",
    MISSING: td.missing.length
      ? `<span class="dim">Nije prikupljeno: ${E(td.missing.join(", "))}</span>`
      : "",
    HEAD: E(
      plan?.headline ||
        `Svi konkurenti (${n}) su ispred na ${by("all").length} provera. Ti vodiš na ${by("lead").length}.`,
    ),
    DEK: E(plan?.dek ?? ""),
    TILES: tilesHtml,
    NK: String(nk),
    NR: String(n),
    NCOL: String(n + 2),
    LEADERS: leaders,
    MHEAD: mhead,
    MATRIX: mrows,
    OTHERS: others || "<span>nema</span>",
    RIVAL_NOTE: E(plan?.rivalNote ?? ""),
    SERP_ROWS: srows,
    TYPE_BARS: tbars,
    FEATURES: feats,
    FACTS: E(facts),
    INTENT: E(plan?.intentNote ?? ""),
    PACK: pack,
    PACK_FACT: E(packFact),
    GBP: gbp,
    EV_ALL: ev(
      by("all"),
      "Ništa: nijedna provera nema sve konkurente ispred tebe.",
    ),
    EV_MOST: ev(by("most"), "Ništa."),
    EV_LEAD: ev(by("lead"), "Ništa."),
    N_ALL: String(by("all").length),
    N_MOST: String(by("most").length),
    N_LEAD: String(by("lead").length),
    AREAS: areas.map((a) => areaHtml(a, n)).join(""),
    LEGEND: rivals
      .map((s, i) => `<span><b>${LETTERS[i]}</b> ${E(s.root)}</span>`)
      .join(" "),
    GAP_TOTAL: fmt(td.linkGap.total, "num"),
    GAP: gapItems,
    AIO: aio,
    GPT: E(gptLine),
    TOPICS:
      td.sharedTopics
        .slice(0, 24)
        .map((t) => `<span>${E(t)}</span>`)
        .join(" ") || "<span>nema</span>",
    NSTEPS: String(moves.reduce((sum, m) => sum + m.steps.length, 0)),
    MOVES:
      movesHtml ||
      '<li class="mv"><div><p>Akcioni plan nije napisan (AI model nije podešen ili nije uspeo). Podaci iznad su kompletni.</p></div></li>',
  };
  // One pass, so a data value that happens to contain {{X}} is never expanded.
  return REPORT_TEMPLATE.replace(
    /\{\{([A-Z_]+)\}\}/g,
    (slot, key: string) => rep[key] ?? slot,
  );
}
