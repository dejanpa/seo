CREATE TABLE `competitor_analysis_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`site` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`stage` text,
	`error` text,
	`report_id` text,
	`created_by_user_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `competitor_analysis_runs_project_created_idx` ON `competitor_analysis_runs` (`project_id`,`created_at`);