// Epic 0 staging schema. Keep existing table/column names for a lossless D1 copy.
// Product-model changes (lead -> deal -> closed project) follow the data cutover.
import { bigint, doublePrecision, index, integer, jsonb, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug"),
  clerkOrgId: text("clerk_org_id"),
  createdAt: text("created_at").notNull(),
}, table => [uniqueIndex("pg_workspaces_slug_unique").on(table.slug), uniqueIndex("pg_workspaces_clerk_org_unique").on(table.clerkOrgId)]);

export const appUsers = pgTable("app_users", {
  id: text("id").primaryKey(),
  clerkUserId: text("clerk_user_id"),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash"), // Legacy accounts only; Clerk accounts have no local password.
  emailVerified: integer("email_verified").notNull().default(0),
  isSystemAdmin: integer("is_system_admin").notNull().default(0),
  authzVersion: integer("authz_version").notNull().default(1),
  mustChangePassword: integer("must_change_password").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [uniqueIndex("pg_app_users_email_unique").on(table.email), uniqueIndex("pg_app_users_clerk_user_unique").on(table.clerkUserId)]);

export const workspaceMembers = pgTable("workspace_members", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id),
  userId: text("user_id").notNull().references(() => appUsers.id),
  role: text("role").notNull(),
  authzVersion: integer("authz_version").notNull().default(1),
  canCreateProjects: integer("can_create_projects").notNull().default(0),
  status: text("status").notNull().default("active"),
  createdAt: text("created_at").notNull(),
}, table => [uniqueIndex("pg_workspace_members_workspace_user_unique").on(table.workspaceId, table.userId), index("pg_workspace_members_user_idx").on(table.userId)]);

export const appSessions = pgTable("app_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => appUsers.id),
  workspaceId: text("workspace_id").references(() => workspaces.id),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
}, table => [index("pg_app_sessions_user_idx").on(table.userId)]);

export const authRateLimits = pgTable("auth_rate_limits", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull(),
  resetAt: text("reset_at").notNull(),
  lockedUntil: text("locked_until"),
});

export const properties = pgTable("properties", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(), // Legacy name: this is the workspace ID.
  address: text("address").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  zip: text("zip"),
  propertyType: text("property_type").notNull(),
  stage: text("stage").notNull(),
  askingPrice: bigint("asking_price", { mode: "bigint" }),
  offerPrice: bigint("offer_price", { mode: "bigint" }),
  arv: bigint("arv", { mode: "bigint" }),
  rehabCost: bigint("rehab_cost", { mode: "bigint" }),
  sellerId: text("seller_id"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [index("pg_properties_workspace_idx").on(table.userId)]);

export const contacts = pgTable("contacts", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  phone: text("phone"),
  email: text("email"),
  company: text("company"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [index("pg_contacts_workspace_idx").on(table.userId)]);

export const tasks = pgTable("tasks", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  dueDate: text("due_date"),
  status: text("status").notNull(),
  propertyId: text("property_id"),
  contactId: text("contact_id"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [index("pg_tasks_workspace_idx").on(table.userId), index("pg_tasks_property_idx").on(table.propertyId)]);

export const projectMembers = pgTable("project_members", {
  id: text("id").primaryKey(),
  propertyId: text("property_id").notNull().references(() => properties.id),
  userId: text("user_id").notNull().references(() => appUsers.id),
  role: text("role").notNull(),
  specialty: text("specialty"),
  grantsJson: text("grants_json").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
}, table => [uniqueIndex("pg_project_members_property_user_unique").on(table.propertyId, table.userId), index("pg_project_members_user_idx").on(table.userId)]);

export const projectContacts = pgTable("project_contacts", {
  propertyId: text("property_id").notNull().references(() => properties.id),
  contactId: text("contact_id").notNull().references(() => contacts.id),
}, table => [uniqueIndex("pg_project_contacts_unique").on(table.propertyId, table.contactId), index("pg_project_contacts_contact_idx").on(table.contactId)]);

export const projectAnalysis = pgTable("project_analysis", {
  propertyId: text("property_id").primaryKey().references(() => properties.id),
  purchasePrice: bigint("purchase_price", { mode: "bigint" }),
  arv: bigint("arv", { mode: "bigint" }),
  closingCosts: bigint("closing_costs", { mode: "bigint" }).notNull().default(sql`0`),
  holdingCosts: bigint("holding_costs", { mode: "bigint" }).notNull().default(sql`0`),
  sellingCostPercent: doublePrecision("selling_cost_percent").notNull().default(0),
  financingCosts: bigint("financing_costs", { mode: "bigint" }).notNull().default(sql`0`),
  otherCosts: bigint("other_costs", { mode: "bigint" }).notNull().default(sql`0`),
  updatedAt: text("updated_at").notNull(),
});

export const projectCostItems = pgTable("project_cost_items", {
  id: text("id").primaryKey(),
  propertyId: text("property_id").notNull().references(() => properties.id),
  category: text("category").notNull(),
  description: text("description").notNull(),
  quantity: doublePrecision("quantity").notNull().default(1),
  unitCost: bigint("unit_cost", { mode: "bigint" }).notNull().default(sql`0`),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [index("pg_project_cost_items_property_idx").on(table.propertyId)]);

export const emailSettings = pgTable("email_settings", {
  id: integer("id").primaryKey(),
  ciphertext: text("ciphertext").notNull(),
  iv: text("iv").notNull(),
  fromAddress: text("from_address").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const emailVerifications = pgTable("email_verifications", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => appUsers.id),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
}, table => [index("pg_email_verifications_user_idx").on(table.userId)]);

export const passwordResetTokens = pgTable("password_reset_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => appUsers.id),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
}, table => [index("pg_password_reset_tokens_user_idx").on(table.userId)]);

export const userIntegrations = pgTable("user_integrations", {
  userId: text("user_id").primaryKey(),
  rentcastCiphertext: text("rentcast_ciphertext").notNull(),
  rentcastIv: text("rentcast_iv").notNull(),
  rentcastLastFour: text("rentcast_last_four").notNull(),
  compCount: integer("comp_count").notNull().default(5),
  searchRadius: integer("search_radius").notNull().default(3),
  updatedAt: text("updated_at").notNull(),
});

export const realieIntegrations = pgTable("realie_integrations", {
  userId: text("user_id").primaryKey(),
  ciphertext: text("ciphertext").notNull(),
  iv: text("iv").notNull(),
  lastFour: text("last_four").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const propertyEnrichment = pgTable("property_enrichment", {
  propertyId: text("property_id").primaryKey(),
  userId: text("user_id").notNull(),
  dataJson: text("data_json"),
  status: text("status").notNull(),
  message: text("message"),
  fetchedAt: text("fetched_at"),
  updatedAt: text("updated_at").notNull(),
});

// New platform capability. Writer must omit passwords, tokens, and API keys.
// Actor IDs remain as text so deleting a user cannot erase the audit trail.
export const auditEvents = pgTable("audit_events", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id"),
  actorUserId: text("actor_user_id"),
  actorClerkId: text("actor_clerk_id"),
  action: text("action").notNull(),
  subjectType: text("subject_type").notNull(),
  subjectId: text("subject_id"),
  summary: jsonb("summary"),
  reason: text("reason"),
  requestId: text("request_id"),
  createdAt: text("created_at").notNull(),
}, table => [index("pg_audit_workspace_created_idx").on(table.workspaceId, table.createdAt), index("pg_audit_actor_created_idx").on(table.actorUserId, table.createdAt)]);
