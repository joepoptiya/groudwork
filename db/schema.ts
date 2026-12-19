import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const workspaces = sqliteTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
});

export const appUsers = sqliteTable("app_users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  emailVerified: integer("email_verified").notNull().default(0),
  isSystemAdmin: integer("is_system_admin").notNull().default(0),
  mustChangePassword: integer("must_change_password").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [uniqueIndex("app_users_email_unique").on(table.email)]);

export const workspaceMembers = sqliteTable("workspace_members", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id),
  userId: text("user_id").notNull().references(() => appUsers.id),
  role: text("role").notNull(),
  canCreateProjects: integer("can_create_projects").notNull().default(0),
  status: text("status").notNull().default("active"),
  createdAt: text("created_at").notNull(),
}, table => [uniqueIndex("workspace_members_user_unique").on(table.userId), index("workspace_members_workspace_idx").on(table.workspaceId)]);

export const appSessions = sqliteTable("app_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => appUsers.id),
  workspaceId: text("workspace_id").references(() => workspaces.id),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
}, table => [index("app_sessions_user_idx").on(table.userId)]);

export const authRateLimits = sqliteTable("auth_rate_limits", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull(),
  resetAt: text("reset_at").notNull(),
  lockedUntil: text("locked_until"),
});

// A deal's property is its one-to-one project record. Membership is scoped to that property.
export const projectMembers = sqliteTable("project_members", {
  id: text("id").primaryKey(),
  propertyId: text("property_id").notNull().references(() => properties.id),
  userId: text("user_id").notNull().references(() => appUsers.id),
  role: text("role").notNull(),
  specialty: text("specialty"),
  grantsJson: text("grants_json").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
}, table => [uniqueIndex("project_members_property_user_unique").on(table.propertyId, table.userId), index("project_members_user_idx").on(table.userId)]);

export const projectContacts = sqliteTable("project_contacts", {
  propertyId: text("property_id").notNull().references(() => properties.id),
  contactId: text("contact_id").notNull().references(() => contacts.id),
}, table => [uniqueIndex("project_contacts_unique").on(table.propertyId, table.contactId), index("project_contacts_contact_idx").on(table.contactId)]);

export const emailSettings = sqliteTable("email_settings", {
  id: integer("id").primaryKey(),
  ciphertext: text("ciphertext").notNull(),
  iv: text("iv").notNull(),
  fromAddress: text("from_address").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const emailVerifications = sqliteTable("email_verifications", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => appUsers.id),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
}, table => [index("email_verifications_user_idx").on(table.userId)]);

export const passwordResetTokens = sqliteTable("password_reset_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => appUsers.id),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
}, table => [index("password_reset_tokens_user_idx").on(table.userId)]);

export const properties = sqliteTable("properties", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  address: text("address").notNull(),
  city: text("city").notNull(),
  state: text("state").notNull(),
  zip: text("zip"),
  propertyType: text("property_type").notNull(),
  stage: text("stage").notNull(),
  askingPrice: integer("asking_price"),
  offerPrice: integer("offer_price"),
  arv: integer("arv"),
  rehabCost: integer("rehab_cost"),
  sellerId: text("seller_id"),
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const contacts = sqliteTable("contacts", {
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
});

export const tasks = sqliteTable("tasks", {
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
});

export const projectAnalysis = sqliteTable("project_analysis", {
  propertyId: text("property_id").primaryKey().references(() => properties.id),
  purchasePrice: integer("purchase_price"),
  arv: integer("arv"),
  closingCosts: integer("closing_costs").notNull().default(0),
  holdingCosts: integer("holding_costs").notNull().default(0),
  sellingCostPercent: real("selling_cost_percent").notNull().default(0),
  financingCosts: integer("financing_costs").notNull().default(0),
  otherCosts: integer("other_costs").notNull().default(0),
  updatedAt: text("updated_at").notNull(),
});

export const projectCostItems = sqliteTable("project_cost_items", {
  id: text("id").primaryKey(),
  propertyId: text("property_id").notNull().references(() => properties.id),
  category: text("category").notNull(),
  description: text("description").notNull(),
  quantity: real("quantity").notNull().default(1),
  unitCost: integer("unit_cost").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, table => [index("project_cost_items_property_idx").on(table.propertyId)]);

export const userIntegrations = sqliteTable("user_integrations", {
  userId: text("user_id").primaryKey(),
  rentcastCiphertext: text("rentcast_ciphertext").notNull(),
  rentcastIv: text("rentcast_iv").notNull(),
  rentcastLastFour: text("rentcast_last_four").notNull(),
  compCount: integer("comp_count").notNull().default(5),
  searchRadius: integer("search_radius").notNull().default(3),
  updatedAt: text("updated_at").notNull(),
});

export const realieIntegrations = sqliteTable("realie_integrations", {
  userId: text("user_id").primaryKey(),
  ciphertext: text("ciphertext").notNull(),
  iv: text("iv").notNull(),
  lastFour: text("last_four").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const propertyEnrichment = sqliteTable("property_enrichment", {
  propertyId: text("property_id").primaryKey(),
  userId: text("user_id").notNull(),
  dataJson: text("data_json"),
  status: text("status").notNull(),
  message: text("message"),
  fetchedAt: text("fetched_at"),
  updatedAt: text("updated_at").notNull(),
});
