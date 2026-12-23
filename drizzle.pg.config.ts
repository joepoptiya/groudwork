import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle-postgres",
  schema: "./db/pg-schema.ts",
  dialect: "postgresql",
});
