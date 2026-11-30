import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { projects } from "./app.schema";

// ============================================================================
// Competitor analysis (fork-only): one row per run of the competitor teardown.
// The finished document is a row in `reports`; this row tracks the run that
// writes it, so the page can show progress and failures.
// ============================================================================

export const competitorAnalysisRuns = sqliteTable(
  "competitor_analysis_runs",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // The analysed site's root domain.
    site: text("site").notNull(),
    status: text("status", { enum: ["running", "completed", "failed"] })
      .notNull()
      .default("running"),
    // Which phase a running run is in, for the progress line.
    stage: text("stage"),
    error: text("error"),
    // The report the run wrote. No FK: deleting the report must not delete
    // the run, and every read is project-scoped anyway.
    reportId: text("report_id"),
    createdByUserId: text("created_by_user_id").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    index("competitor_analysis_runs_project_created_idx").on(
      table.projectId,
      table.createdAt,
    ),
  ],
);
