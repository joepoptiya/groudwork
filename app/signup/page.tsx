import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getAppUser } from "../../lib/app-auth";
import LocalCrm from "../local-crm";
import AuthForm from "../auth-form";

export const dynamic = "force-dynamic";
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ __clerk_status?: string }> }) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    if (!env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")) redirect("/");
    const { __clerk_status: status } = await searchParams;
    return <LocalCrm publishableKey={env.CLERK_PUBLISHABLE_KEY} signUp={status !== "sign_in"} />;
  }
  const user = await getAppUser();
  if (user) redirect(user.userId ? "/" : "/admin");
  return <AuthForm mode="signup" />;
}
