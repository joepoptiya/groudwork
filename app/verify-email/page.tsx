import { redirect } from "next/navigation";
import { env } from "cloudflare:workers";
import VerifyButton from "./verify-button";

export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") redirect("/");
  const { token } = await searchParams;
  return <main className="auth-page"><div className="auth-card"><h1>Verify your email</h1><p>Confirm your address to activate your Groundwork workspace.</p>{token ? <VerifyButton token={token} /> : <p className="auth-error">Verification link is missing its token.</p>}</div></main>;
}
