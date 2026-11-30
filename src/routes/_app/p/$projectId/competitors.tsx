import { createFileRoute } from "@tanstack/react-router";
import { CompetitorAnalysisPage } from "@/client/features/competitor-analysis/CompetitorAnalysisPage";

export const Route = createFileRoute("/_app/p/$projectId/competitors")({
  component: CompetitorsRoute,
});

function CompetitorsRoute() {
  const { projectId } = Route.useParams();
  // Keyed so switching projects resets the form to the new project's domain.
  return <CompetitorAnalysisPage key={projectId} projectId={projectId} />;
}
