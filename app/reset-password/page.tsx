import { redirect } from "next/navigation";
import { env } from "cloudflare:workers";
import type { Metadata } from "next";
import { Home, LockKeyhole } from "lucide-react";
import { validResetToken } from "../../lib/password-reset";
import ResetPasswordForm from "./reset-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") redirect("/");
  const { token } = await searchParams;
  return <main className="auth-page"><div className="auth-card">
    <a className="auth-brand" href="/"><span><Home size={22} /></span><strong>groundwork<span>.</span></strong></a>
    <div className="auth-icon"><LockKeyhole size={22} /></div>
    <h1>Set a new password</h1>
    <p>Choose a password of at least 12 characters. After saving it, sign in with your login email.</p>
    {validResetToken(token) ? <ResetPasswordForm token={token} /> : <div className="auth-error" role="alert">This reset link is missing or invalid. Request a new one.</div>}
    <div className="auth-footer"><a href="/forgot-password">Request a new link</a> · <a href="/login">Back to sign in</a></div>
  </div></main>;
}
