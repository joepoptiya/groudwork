ALTER TABLE "app_users" ADD COLUMN "authz_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "authz_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "clerk_org_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "pg_workspaces_clerk_org_unique" ON "workspaces" USING btree ("clerk_org_id");