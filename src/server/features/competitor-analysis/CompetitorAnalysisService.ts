import { env } from "cloudflare:workers";
import {
  checkUsageCreditsDepleted,
  type BillingCustomerContext,
} from "@/server/billing/subscription";
import { ReportService } from "@/server/features/reports/services/ReportService";
import { AppError } from "@/server/lib/errors";
import { LOCATION_OPTIONS } from "@/shared/keyword-locations";
import {
  getOptionalEnvValue,
  isHostedServerAuthMode,
} from "@/server/lib/runtime-env";
import {
  CompetitorAnalysisRepository as repo,
  type CompetitorAnalysisRun,
} from "./CompetitorAnalysisRepository";
import { rootDomain } from "./domains";
import { writePlan } from "./plan";
import { renderReport } from "./report/render";
import { scoreTeardown } from "./report/score";
import { sharedTopics } from "./teardown";
import type {
  AnalysisInput,
  LiveChecks,
  MetricsState,
  RivalsState,
  SerpState,
  Teardown,
} from "./types";

// Runs the competitor teardown (ported from the REA SEO skill) as a workflow
// and saves the finished document as a project report, which gives the page
// its viewer, PDF export and share link for free.

export type CompetitorAnalysisJob = {
  runId: string;
  projectId: string;
  input: AnalysisInput;
};

export const STAGES = {
  rivals: "Biram ključne reči i konkurente",
  serp: "Čitam Google rezultate",
  metrics: "Prikupljam podatke o sajtovima",
  live: "Proveravam stranice uživo",
  report: "Pišem izveštaj",
} as const;

const ACTIVE_WORKFLOW_STATUSES = new Set([
  "queued",
  "running",
  "waiting",
  "waitingForPause",
  "paused",
]);
const STARTUP_GRACE_MS = 60_000;
const MONTHS = [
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

type CompetitorRunView = Pick<
  CompetitorAnalysisRun,
  "id" | "site" | "status" | "stage" | "error" | "reportId" | "createdAt"
>;

const view = (run: CompetitorAnalysisRun): CompetitorRunView => ({
  id: run.id,
  site: run.site,
  status: run.status,
  stage: run.stage,
  error: run.error,
  reportId: run.reportId,
  createdAt: run.createdAt,
});

/** Fails a running run whose workflow has stopped, so it never shows as running forever. */
async function reconcile(run: CompetitorAnalysisRun) {
  if (run.status !== "running") return run;
  if (Date.now() - Date.parse(run.createdAt) < STARTUP_GRACE_MS) return run;
  const status = await env.AI_VISIBILITY_WORKFLOW.get(run.id)
    .then((instance) => instance.status())
    .catch(() => null);
  if (status && ACTIVE_WORKFLOW_STATUSES.has(status.status)) return run;
  const error = "Analiza je prekinuta pre kraja. Pokrenite je ponovo.";
  await repo.updateRun(run.id, { status: "failed", error });
  return { ...run, status: "failed" as const, error };
}

async function listRuns(projectId: string) {
  const runs = await repo.listRuns(projectId, 10);
  return Promise.all(runs.map(async (run) => view(await reconcile(run))));
}

async function getRun(projectId: string, runId: string) {
  const run = await repo.getRun(projectId, runId);
  if (!run) throw new AppError("NOT_FOUND");
  return view(await reconcile(run));
}

async function startRun(
  params: {
    project: {
      id: string;
      name: string;
      domain: string | null;
      locationCode: number;
      languageCode: string;
    };
    site: string;
    competitors: string[];
    keywords: string[];
  },
  customer: BillingCustomerContext,
) {
  const { project } = params;
  if (!(await getOptionalEnvValue("DATAFORSEO_API_KEY")))
    throw new AppError(
      "VALIDATION_ERROR",
      "DATAFORSEO_API_KEY nije podešen, pa analiza ne može da se pokrene.",
    );
  if (
    (await isHostedServerAuthMode()) &&
    (await checkUsageCreditsDepleted(customer)).depleted
  )
    throw new AppError(
      "INSUFFICIENT_CREDITS",
      "Za analizu konkurencije su potrebni krediti.",
    );
  const site = rootDomain(params.site || project.domain || "");
  if (!site.includes("."))
    throw new AppError("VALIDATION_ERROR", "Unesite ispravan URL sajta.");
  const [latest] = await listRuns(project.id);
  if (latest?.status === "running")
    throw new AppError(
      "VALIDATION_ERROR",
      "Analiza je već u toku. Sačekajte da se završi.",
    );

  // A project named after its domain has no business name; use the label.
  const brand =
    project.name.includes(".") || !project.name.trim()
      ? site.split(".")[0]
      : project.name.trim();
  const id = crypto.randomUUID();
  await repo.createRun({
    id,
    projectId: project.id,
    site,
    stage: STAGES.rivals,
    createdByUserId: customer.userId,
  });
  const job: CompetitorAnalysisJob = {
    runId: id,
    projectId: project.id,
    input: {
      site,
      brand,
      competitors: params.competitors,
      keywords: params.keywords,
      locationCode: project.locationCode,
      languageCode: project.languageCode,
    },
  };
  try {
    await env.AI_VISIBILITY_WORKFLOW.create({
      id,
      params: {
        competitorAnalysis: job,
        // Only the billing fields: the request context is not serializable.
        customer: {
          organizationId: customer.organizationId,
          userId: customer.userId,
          userEmail: customer.userEmail,
          projectId: project.id,
        },
      },
    });
  } catch (error) {
    await repo.updateRun(id, {
      status: "failed",
      error: "Analiza nije mogla da se pokrene.",
    });
    throw error;
  }
  return getRun(project.id, id);
}

async function setStage(runId: string, stage: string) {
  await repo.updateRun(runId, { stage });
}

async function failRun(runId: string, error: unknown) {
  const message =
    error instanceof AppError && error.code === "VALIDATION_ERROR"
      ? error.message
      : error instanceof AppError && error.code === "INSUFFICIENT_CREDITS"
        ? "Nema dovoljno kredita za analizu."
        : "Analiza nije uspela. Pokušajte ponovo.";
  await repo.updateRun(runId, { status: "failed", error: message });
}

function reportTitle(site: string, now: Date) {
  const time = now.toISOString().slice(11, 16);
  return `Konkurencija: ${site}, ${now.getUTCDate()}. ${MONTHS[now.getUTCMonth()]} ${now.getUTCFullYear()}. ${time} UTC`;
}

const headingsOf = (checks: LiveChecks) =>
  "error" in checks.onpage ? [] : checks.onpage.headings;

/** Last step: score, plan, render and save the report, then finish the run. */
async function finishRun(
  job: CompetitorAnalysisJob,
  customer: BillingCustomerContext,
  {
    rivals,
    serp,
    metrics,
    live,
  }: {
    rivals: RivalsState;
    serp: SerpState;
    metrics: MetricsState;
    live: LiveChecks[];
  },
) {
  const aiOverview = new Set(serp.aiOverviewRefs);
  const sites = serp.sites.map((site, index) => {
    const siteMetrics = metrics.sites[site.root];
    const name = (siteMetrics.gbp?.name ?? site.brand).toLowerCase();
    return {
      ...site,
      ...live[index],
      metrics: siteMetrics,
      inAiOverview: [...aiOverview].some(
        (root) => root === site.root || root.endsWith(`.${site.root}`),
      ),
      inPack: serp.localPack.some((entry) => {
        const title = entry.title.toLowerCase();
        return Boolean(name) && (title.includes(name) || name.includes(title));
      }),
    };
  });
  const teardown: Teardown = {
    site: job.input.site,
    brand: job.input.brand,
    keyword: rivals.primary,
    matrix: rivals.matrix,
    serp: {
      rows: serp.rows,
      features: serp.features,
      aiOverviewRefs: serp.aiOverviewRefs,
      localPack: serp.localPack,
    },
    sites,
    linkGap: metrics.linkGap,
    chatgptSources: metrics.chatgptSources,
    sharedTopics: sharedTopics(
      live.slice(1).map(headingsOf),
      headingsOf(live[0]),
    ),
    missing: metrics.missing,
    calls: rivals.calls + serp.calls + metrics.calls,
  };
  const areas = scoreTeardown(teardown);
  const plan = await writePlan(teardown, areas, customer);
  const now = new Date();
  const html = renderReport(teardown, areas, plan, {
    now,
    locationLabel:
      LOCATION_OPTIONS.find((o) => o.code === job.input.locationCode)?.label ??
      "",
  });
  const rivalList = sites
    .slice(1)
    .map((s) => s.root)
    .join(", ");
  const saved = await ReportService.saveReport({
    projectId: job.projectId,
    organizationId: customer.organizationId,
    title: reportTitle(job.input.site, now),
    summary: [
      plan?.headline ?? `Analiza konkurencije za ${job.input.site}`,
      `Konkurenti: ${rivalList}. Glavna ključna reč: ${rivals.primary}.`,
    ].join("\n\n"),
    html,
    skill: "competitor-analysis",
    createdBy: "Konkurencija",
    createdByUserId: customer.userId,
  });
  await repo.updateRun(job.runId, {
    status: "completed",
    stage: null,
    reportId: saved.reportId,
  });
}

export const CompetitorAnalysisService = {
  startRun,
  listRuns,
  setStage,
  failRun,
  finishRun,
};
