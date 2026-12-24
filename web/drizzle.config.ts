import { defineConfig } from "drizzle-kit";

// Generating migrations needs no database. Applying them does.
const url = process.env.DATABASE_URL;

export default defineConfig({
  out: "./src/server/db/migrations",
  schema: "./src/server/db/pg-schema.ts",
  dialect: "postgresql",
  ...(url ? { dbCredentials: { url } } : {}),
});
