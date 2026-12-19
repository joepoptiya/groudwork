CREATE TABLE `property_enrichment` (
	`property_id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`data_json` text,
	`status` text NOT NULL,
	`message` text,
	`fetched_at` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `user_integrations` (
	`user_id` text PRIMARY KEY NOT NULL,
	`rentcast_ciphertext` text NOT NULL,
	`rentcast_iv` text NOT NULL,
	`rentcast_last_four` text NOT NULL,
	`updated_at` text NOT NULL
);
