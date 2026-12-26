CREATE TABLE `road_atlas_account_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`contact_email` text DEFAULT '' NOT NULL,
	`emergency_name` text DEFAULT '' NOT NULL,
	`emergency_phone` text DEFAULT '' NOT NULL,
	`share_contact` integer DEFAULT 0 NOT NULL,
	`revision` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `road_atlas_local_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`salt` text NOT NULL,
	`password_hash` text NOT NULL,
	`role` text NOT NULL,
	`disabled` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `road_atlas_local_accounts_email_unique` ON `road_atlas_local_accounts` (`email`);--> statement-breakpoint
CREATE TABLE `road_atlas_local_auth_attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`until` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `road_atlas_local_invitations` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `road_atlas_local_invitations_email_unique` ON `road_atlas_local_invitations` (`email`);--> statement-breakpoint
CREATE TABLE `road_atlas_local_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `road_atlas_local_sessions_user` ON `road_atlas_local_sessions` (`user_id`);--> statement-breakpoint
ALTER TABLE `road_atlas_members` ADD `user_id` text;--> statement-breakpoint
CREATE INDEX `road_atlas_members_user` ON `road_atlas_members` (`user_id`);--> statement-breakpoint
CREATE INDEX `road_atlas_members_email` ON `road_atlas_members` (`email`);