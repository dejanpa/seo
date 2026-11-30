import type { WorkflowStep } from "cloudflare:workers";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import {
  CompetitorAnalysisService as service,
  STAGES,
  type CompetitorAnalysisJob,
} from "@/server/features/competitor-analysis/CompetitorAnalysisService";
import {
  chooseRivals,
  readSerp,
} from "@/server/features/competitor-analysis/collect";
import { collectMetrics } from "@/server/features/competitor-analysis/metrics";
import { liveChecks } from "@/server/features/competitor-analysis/teardown";
import { pgStep } from "./pgStep";

// The competitor analysis rides the AI visibility workflow binding (like the
// research setup does), so it needs no workflow infrastructure of its own.

// Paid steps run once: a retry would bill the calls again.
const PAID = {
  retries: { limit: 0, delay: "1 second" as const },
  timeout: "10 minutes" as const,
};
// Reading public pages is free, so it may retry.
const FREE = {
  retries: { limit: 1, delay: "10 seconds" as const },
  timeout: "10 minutes" as const,
};

export async function runCompetitorAnalysis(
  step: WorkflowStep,
  job: CompetitorAnalysisJob,
  customer: BillingCustomerContext,
) {
  const { runId, input } = job;
  try {
    const rivals = await pgStep(step, "ca-rivals", PAID, () =>
      chooseRivals(input, customer),
    );
    const serp = await pgStep(step, "ca-serp", PAID, async () => {
      await service.setStage(runId, STAGES.serp);
      return readSerp(input, rivals, customer);
    });
    const metrics = await pgStep(step, "ca-metrics", PAID, async () => {
      await service.setStage(runId, STAGES.metrics);
      return collectMetrics(input, rivals, serp, customer);
    });
    const live = await pgStep(step, "ca-live", FREE, async () => {
      await service.setStage(runId, STAGES.live);
      return Promise.all(
        serp.sites.map((site) => liveChecks(site, rivals.primary)),
      );
    });
    await pgStep(step, "ca-report", PAID, async () => {
      await service.setStage(runId, STAGES.report);
      await service.finishRun(job, customer, { rivals, serp, metrics, live });
    });
  } catch (error) {
    console.error(`[competitor-analysis] ${runId} failed:`, error);
    await pgStep(step, "ca-mark-failed", FREE, () =>
      service.failRun(runId, error),
    );
  }
}
