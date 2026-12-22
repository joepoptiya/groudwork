import { redirect } from "next/navigation";
import { env } from "cloudflare:workers";
import { Home, LockKeyhole } from "lucide-react";
import ForgotPasswordForm from "./request-form";

export default function ForgotPasswordPage() {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") redirect("/");
  return <main className="auth-page"><div className="auth-card">
    <a className="auth-brand" href="/"><span><Home size={22} /></span><strong>groundwork<span>.</span></strong></a>
    <div className="auth-icon"><LockKeyhole size={22} /></div>
    <h1>Recover your account</h1>
    <p>Enter your login email and we&apos;ll send a link to set a new password. If no email arrives, ask your system admin to check Groundwork&apos;s email settings.</p>
    <ForgotPasswordForm />
    <details className="auth-help"><summary>Forgot your login email?</summary><p>Your login name is your email address. Search your inboxes for a Groundwork invitation or verification email, or ask your workspace admin to check the Team page for your account. System admins can check the email used during initial setup.</p></details>
    <div className="auth-footer"><a href="/login">Back to sign in</a></div>
  </div></main>;
}
