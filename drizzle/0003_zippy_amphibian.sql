CREATE TABLE `road_atlas_live_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`trip_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`label` text NOT NULL,
	`vehicle_id` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`points` text DEFAULT '[]' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL
);
