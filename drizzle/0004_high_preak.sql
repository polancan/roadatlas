CREATE TABLE `road_atlas_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`trip_id` text DEFAULT '' NOT NULL,
	`title` text NOT NULL,
	`file_name` text NOT NULL,
	`mime` text NOT NULL,
	`bytes` integer NOT NULL,
	`category` text NOT NULL,
	`valid_until` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`trashed_at` integer
);
--> statement-breakpoint
CREATE INDEX `road_atlas_documents_scope_trip` ON `road_atlas_documents` (`scope`,`trip_id`);--> statement-breakpoint
CREATE TABLE `road_atlas_planning_records` (
	`scope` text NOT NULL,
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`payload` text NOT NULL,
	`revision` integer NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`scope`, `kind`, `id`)
);
--> statement-breakpoint
CREATE INDEX `road_atlas_planning_scope_kind` ON `road_atlas_planning_records` (`scope`,`kind`);