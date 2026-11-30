import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { competitorAnalysisRuns } from "@/db/schema";

// Every app read filters on project_id as well as id: callers authorize the
// project, not the run.

export type CompetitorAnalysisRun = typeof competitorAnalysisRuns.$inferSelect;

async function createRun(values: {
  id: string;
  projectId: string;
  site: string;
  stage: string;
  createdByUserId: string;
}) {
  const now = new Date().toISOString();
  await db
    .insert(competitorAnalysisRuns)
    .values({ ...values, createdAt: now, updatedAt: now });
}

async function updateRun(
  runId: string,
  values: Partial<
    Pick<CompetitorAnalysisRun, "status" | "stage" | "error" | "reportId">
  >,
) {
  await db
    .update(competitorAnalysisRuns)
    .set({ ...values, updatedAt: new Date().toISOString() })
    .where(eq(competitorAnalysisRuns.id, runId));
}

async function getRun(projectId: string, runId: string) {
  const [row] = await db
    .select()
    .from(competitorAnalysisRuns)
    .where(
      and(
        eq(competitorAnalysisRuns.projectId, projectId),
        eq(competitorAnalysisRuns.id, runId),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function listRuns(projectId: string, limit: number) {
  return db
    .select()
    .from(competitorAnalysisRuns)
    .where(eq(competitorAnalysisRuns.projectId, projectId))
    .orderBy(desc(competitorAnalysisRuns.createdAt))
    .limit(limit);
}

export const CompetitorAnalysisRepository = {
  createRun,
  updateRun,
  getRun,
  listRuns,
};
