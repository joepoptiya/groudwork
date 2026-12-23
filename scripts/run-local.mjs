import { loadEnvFile } from "node:process";

try {
  loadEnvFile(new URL("../.dev.vars", import.meta.url));
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

await import("../node_modules/next/dist/bin/next");
