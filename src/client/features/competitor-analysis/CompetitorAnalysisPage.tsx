import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, FileDown, Play } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/client/components/PageHeader";
import { QueryError } from "@/client/components/QueryState";
import { SkeletonPage } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/client/components/ui/field";
import { Input } from "@/client/components/ui/input";
import { Spinner } from "@/client/components/ui/spinner";
import { Textarea } from "@/client/components/ui/textarea";
import { ReportViewer } from "@/client/features/reports/ReportViewer";
import { getErrorCode } from "@/client/lib/error-messages";
import { formatRelativeTime } from "@/client/lib/relative-time";
import {
  listCompetitorAnalysisRuns,
  startCompetitorAnalysis,
} from "@/serverFunctions/competitorAnalysis";

// Competitor analysis (fork-only): a form to start the REA SEO teardown, the
// progress of a running analysis, and the finished report with PDF export.

type Run = Awaited<
  ReturnType<typeof listCompetitorAnalysisRuns>
>["runs"][number];

const runsKey = (projectId: string) => ["competitorAnalysisRuns", projectId];

function startErrorMessage(error: unknown) {
  switch (getErrorCode(error)) {
    case "INSUFFICIENT_CREDITS":
      return "Nema dovoljno kredita za analizu.";
    case "VALIDATION_ERROR":
      return "Proverite URL sajta. Ako je analiza već u toku, sačekajte da se završi.";
    default:
      return "Analiza nije mogla da se pokrene. Pokušajte ponovo.";
  }
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString("sr-Latn", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function CompetitorAnalysisPage({ projectId }: { projectId: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const runsQuery = useQuery({
    queryKey: runsKey(projectId),
    queryFn: () => listCompetitorAnalysisRuns({ data: { projectId } }),
    refetchInterval: (query) =>
      query.state.data?.runs.some((run) => run.status === "running")
        ? 5000
        : false,
  });

  if (runsQuery.isPending) return <SkeletonPage />;
  if (runsQuery.isError)
    return (
      <div className="mx-auto max-w-7xl px-4 py-4 md:px-6 md:py-6">
        <QueryError
          variant="page"
          title="Analize nisu učitane"
          error={runsQuery.error}
          fallback="Pokušajte ponovo za trenutak."
        />
      </div>
    );

  const { runs, projectDomain } = runsQuery.data;
  const latest = runs[0];
  const running = latest?.status === "running";
  const reports = runs.filter((run) => run.reportId);
  const shown = reports.find((run) => run.id === selectedId) ?? reports[0];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-4 md:px-6 md:py-6">
      <PageHeader
        title="Konkurencija"
        description="Ko vas prestiže na Google-u, po čemu se razlikuje od vas i šta da uradite. Rezultat je izveštaj koji možete preuzeti kao PDF."
      />

      <AnalysisForm
        projectId={projectId}
        projectDomain={projectDomain ?? ""}
        disabled={running}
      />

      {running ? (
        <Alert>
          <Spinner />
          <AlertDescription>
            Analiza za {latest.site} je u toku: {latest.stage ?? "pokrećem"}…
            Obično traje 3 do 8 minuta. Stranicu možete zatvoriti.
          </AlertDescription>
        </Alert>
      ) : null}
      {latest?.status === "failed" ? (
        <Alert variant="destructive">
          <AlertDescription>
            Poslednja analiza ({latest.site}) nije uspela:{" "}
            {latest.error ?? "nepoznata greška"}
          </AlertDescription>
        </Alert>
      ) : null}

      {shown?.reportId ? (
        <ReportSection
          run={shown}
          reportId={shown.reportId}
          others={reports}
          onSelect={setSelectedId}
        />
      ) : null}
    </div>
  );
}

function AnalysisForm({
  projectId,
  projectDomain,
  disabled,
}: {
  projectId: string;
  projectDomain: string;
  disabled: boolean;
}) {
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: (data: {
      site: string;
      competitors: string[];
      keywords: string[];
    }) => startCompetitorAnalysis({ data: { projectId, ...data } }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: runsKey(projectId) }),
  });
  const form = useForm({
    defaultValues: {
      site: projectDomain,
      competitors: ["", "", ""],
      keywords: "",
    },
    onSubmit: ({ value }) => {
      start.mutate({
        site: value.site.trim(),
        competitors: value.competitors.map((c) => c.trim()).filter(Boolean),
        keywords: [
          ...new Set(
            value.keywords
              .split(/[\n,]/)
              .map((k) => k.trim().toLowerCase())
              .filter(Boolean),
          ),
        ].slice(0, 10),
      });
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Nova analiza</CardTitle>
        <CardDescription>
          Ostavite konkurente i ključne reči prazne i biraće se automatski:
          ključne reči na kojima se sajt rangira, i sajtovi koji ga na njima
          najčešće prestižu. Analiza pravi oko 35 DataForSEO poziva (otprilike 1
          do 2 USD kredita).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <fieldset disabled={disabled || start.isPending}>
            <FieldGroup>
              <form.Field name="site">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor="ca-site">URL sajta</FieldLabel>
                    <Input
                      id="ca-site"
                      placeholder="primer.rs"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                      required
                    />
                  </Field>
                )}
              </form.Field>
              <Field>
                <FieldLabel htmlFor="ca-competitor-0">
                  Konkurenti (do 3)
                </FieldLabel>
                <div className="grid gap-2 md:grid-cols-3">
                  {[0, 1, 2].map((index) => (
                    <form.Field key={index} name={`competitors[${index}]`}>
                      {(field) => (
                        <Input
                          id={`ca-competitor-${index}`}
                          aria-label={`Konkurent ${index + 1}`}
                          placeholder="automatski"
                          value={field.state.value}
                          onChange={(e) => field.handleChange(e.target.value)}
                        />
                      )}
                    </form.Field>
                  ))}
                </div>
                <FieldDescription>
                  Prazna polja popunjava analiza sajtovima koji vas najčešće
                  prestižu.
                </FieldDescription>
              </Field>
              <form.Field name="keywords">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor="ca-keywords">
                      Ključne reči (do 10, jedna po redu)
                    </FieldLabel>
                    <Textarea
                      id="ca-keywords"
                      rows={4}
                      placeholder="automatski"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                    <FieldDescription>
                      Prva je glavna ključna reč: za nju se detaljno porede
                      stranice i Google rezultati.
                    </FieldDescription>
                  </Field>
                )}
              </form.Field>
              {start.isError ? (
                <Alert variant="destructive">
                  <AlertDescription>
                    {startErrorMessage(start.error)}
                  </AlertDescription>
                </Alert>
              ) : null}
              <div>
                <Button type="submit">
                  {start.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Play data-icon="inline-start" />
                  )}
                  Pokreni analizu
                </Button>
              </div>
            </FieldGroup>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}

function ReportSection({
  run,
  reportId,
  others,
  onSelect,
}: {
  run: Run;
  reportId: string;
  others: Run[];
  onSelect: (runId: string) => void;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Izveštaj: {run.site}</h2>
          <p className="text-sm text-muted-foreground">
            {formatDate(run.createdAt)} ({formatRelativeTime(run.createdAt)})
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <a href={`/r/${reportId}`} target="_blank" rel="noreferrer" />
            }
          >
            <ExternalLink data-icon="inline-start" />
            Otvori u novom tabu
          </Button>
          {/* `?print=1` serves the report with a print() call, so the new tab
              opens the browser's "Save as PDF" dialog. */}
          <Button
            onClick={() =>
              window.open(`/r/${reportId}?print=1`, "_blank", "noopener")
            }
          >
            <FileDown data-icon="inline-start" />
            Preuzmi PDF
          </Button>
        </div>
      </div>
      <div className="h-[80vh]">
        <ReportViewer
          src={`/r/${reportId}`}
          title={`Konkurencija: ${run.site}`}
        />
      </div>
      {others.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Ranije analize:</span>
          {others.map((other) => (
            <Button
              key={other.id}
              size="sm"
              variant={other.id === run.id ? "secondary" : "ghost"}
              onClick={() => onSelect(other.id)}
            >
              {other.site} · {formatDate(other.createdAt)}
            </Button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
