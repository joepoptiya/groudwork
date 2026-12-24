import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required for the Postgres migration.");

export default defineConfig({
  out: "./drizzle-postgres",
  schema: "./src/server/db/pg-schema.ts",
  dialect: "postgresql",
  dbCredentials: { url },
});
