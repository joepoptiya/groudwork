import { env } from "cloudflare:workers";
import { notFound } from "next/navigation";
import StagingClerkScreen from "./staging-clerk-screen";

export const dynamic = "force-dynamic";

export default function EpicZeroPage() {
  if (env.EPIC0_STAGING_ENABLED !== "1") notFound();
  if (!env.CLERK_PUBLISHABLE_KEY) {
    return <main className="auth-page"><div className="auth-card"><h1>Staging sign-in unavailable</h1><p>The Clerk publishable key has not been configured.</p></div></main>;
  }
  return <StagingClerkScreen publishableKey={env.CLERK_PUBLISHABLE_KEY} />;
}
