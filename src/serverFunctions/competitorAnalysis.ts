import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CompetitorAnalysisService } from "@/server/features/competitor-analysis/CompetitorAnalysisService";
import { requireProjectContext } from "@/serverFunctions/middleware";

// The `projectId` field in each validator is what triggers project
// authorization; the service never authorizes.

const startSchema = z.object({
  projectId: z.string().min(1),
  site: z.string().trim().max(255),
  competitors: z.array(z.string().trim().min(1).max(255)).max(3),
  keywords: z.array(z.string().trim().min(1).max(80)).max(10),
});

export const startCompetitorAnalysis = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(startSchema)
  .handler(({ data, context }) =>
    CompetitorAnalysisService.startRun(
      {
        project: context.project,
        site: data.site,
        competitors: data.competitors,
        keywords: data.keywords,
      },
      context,
    ),
  );

export const listCompetitorAnalysisRuns = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ context }) => ({
    projectDomain: context.project.domain,
    runs: await CompetitorAnalysisService.listRuns(context.projectId),
  }));
