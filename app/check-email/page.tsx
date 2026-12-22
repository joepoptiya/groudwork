import { redirect } from "next/navigation";
import { env } from "cloudflare:workers";
export default function CheckEmailPage() {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") redirect("/");
  return <main className="auth-page"><div className="auth-card"><h1>Check your email</h1><p>We sent a verification link to the address you used. Open it to activate your workspace, then sign in.</p><div className="auth-footer"><a href="/login">Back to sign in</a></div></div></main>;
}
