import { spawnSync } from "node:child_process";
import path from "node:path";
import { projectRoot } from "./sites-env.mjs";
import { readExecutionProfile } from "./execution-profile.mjs";

const managedLinux = readExecutionProfile() === "managed-linux";
const command = managedLinux ? "bash" : process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const args = managedLinux
  ? [path.join(projectRoot, "scripts/install-pnpm.sh")]
  : ["install", "--frozen-lockfile"];
const result = spawnSync(command, args, { cwd: projectRoot, stdio: "inherit" });
if (result.error) throw result.error;
process.exit(result.status ?? 1);
