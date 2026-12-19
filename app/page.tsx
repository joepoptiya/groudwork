import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { requireAppUser } from "../lib/app-auth";
import Workspace from "./workspace";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (env.EPIC0_STAGING_ENABLED === "1") redirect("/epic0");
  const setupComplete = await env.DB?.prepare("SELECT id FROM app_users WHERE is_system_admin = 1 LIMIT 1").first();
  if (!setupComplete) redirect("/setup");
  const user = await requireAppUser("/");
  return <Workspace displayName={user.displayName} email={user.email} workspaceName={user.workspaceName} role={user.role} isSystemAdmin={user.isSystemAdmin} />;
}
