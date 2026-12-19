PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_app_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`workspace_id` text,
	`expires_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `app_users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workspace_id`) REFERENCES `workspaces`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_app_sessions`("token_hash", "user_id", "workspace_id", "expires_at", "created_at") SELECT "token_hash", "user_id", "workspace_id", "expires_at", "created_at" FROM `app_sessions`;--> statement-breakpoint
DROP TABLE `app_sessions`;--> statement-breakpoint
ALTER TABLE `__new_app_sessions` RENAME TO `app_sessions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `app_sessions_user_idx` ON `app_sessions` (`user_id`);