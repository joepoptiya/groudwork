import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle-postgres",
  schema: "./src/server/db/pg-schema.ts",
  dialect: "postgresql",
});
