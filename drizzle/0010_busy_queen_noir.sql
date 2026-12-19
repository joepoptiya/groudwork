CREATE TABLE `project_analysis` (
	`property_id` text PRIMARY KEY NOT NULL,
	`purchase_price` integer,
	`arv` integer,
	`closing_costs` integer DEFAULT 0 NOT NULL,
	`holding_costs` integer DEFAULT 0 NOT NULL,
	`selling_cost_percent` real DEFAULT 0 NOT NULL,
	`financing_costs` integer DEFAULT 0 NOT NULL,
	`other_costs` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `project_cost_items` (
	`id` text PRIMARY KEY NOT NULL,
	`property_id` text NOT NULL,
	`category` text NOT NULL,
	`description` text NOT NULL,
	`quantity` real DEFAULT 1 NOT NULL,
	`unit_cost` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `project_cost_items_property_idx` ON `project_cost_items` (`property_id`);