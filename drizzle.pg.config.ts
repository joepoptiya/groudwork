import { defineConfig } from "drizzle-kit";

// Generates a separate Postgres migration. The live Sites build still applies
// only the SQLite migrations in ./drizzle to its current D1 database.
export default defineConfig({
  out: "./drizzle-postgres",
  schema: "./db/pg-schema.ts",
  dialect: "postgresql",
});
