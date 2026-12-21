import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getChatGPTUser } from "../chatgpt-auth";
import AuthForm from "../auth-form";
import { normalizeEmail } from "../../lib/app-auth";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") redirect("/");
  if (env.EPIC0_STAGING_ENABLED === "1") redirect("/epic0");
  const existing = await env.DB?.prepare("SELECT id FROM app_users WHERE is_system_admin = 1 LIMIT 1").first();
  if (existing) redirect("/login");
  const user = await getChatGPTUser();
  if (!user || normalizeEmail(user.email) !== normalizeEmail(env.BOOTSTRAP_OWNER_EMAIL)) return <main className="auth-page"><div className="auth-card"><h1>Owner setup unavailable</h1><p>Sign in to this private Site with the owner account to create the first administrator.</p></div></main>;
  return <AuthForm mode="setup" email={user.email} />;
}
