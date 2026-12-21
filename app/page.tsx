import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { requireAppUser } from "../lib/app-auth";
import Workspace from "./workspace";
import LocalCrm from "./local-crm";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ __clerk_status?: string }> }) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    if (!env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")) {
      return <main className="auth-page"><p>Set the Clerk development publishable key to open the local CRM.</p></main>;
    }
    const { __clerk_status: status } = await searchParams;
    return <LocalCrm publishableKey={env.CLERK_PUBLISHABLE_KEY} signUp={status === "sign_up"} />;
  }
  if (env.EPIC0_STAGING_ENABLED === "1") redirect("/epic0");
  const setupComplete = await env.DB?.prepare("SELECT id FROM app_users WHERE is_system_admin = 1 LIMIT 1").first();
  if (!setupComplete) redirect("/setup");
  const user = await requireAppUser("/");
  return <Workspace displayName={user.displayName} email={user.email} workspaceName={user.workspaceName} role={user.role} isSystemAdmin={user.isSystemAdmin} />;
}
