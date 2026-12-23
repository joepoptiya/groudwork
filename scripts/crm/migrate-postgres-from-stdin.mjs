// Apply checked-in Postgres migrations without putting DATABASE_URL in a
// command line, shell history, or a repository file. Send one URL on stdin.
import { spawn } from "node:child_process";

const connectionString = await new Promise((resolve, reject) => {
  process.stdin.once("data", chunk => resolve(String(chunk).trim()));
  process.stdin.once("error", reject);
});
process.stdin.pause();

if (!connectionString.startsWith("postgresql://") && !connectionString.startsWith("postgres://")) {
  throw new Error("Expected a PostgreSQL connection string on stdin.");
}

const child = spawn(
  process.execPath,
  ["node_modules/drizzle-kit/bin.cjs", "migrate", "--config", "drizzle.pg.migrate.config.ts"],
  { stdio: "inherit", env: { ...process.env, DATABASE_URL: connectionString } },
);

child.once("error", error => {
  process.stderr.write(`Could not start migration: ${error.message}\n`);
  process.exitCode = 1;
});
child.once("exit", code => {
  process.exitCode = code ?? 1;
});
