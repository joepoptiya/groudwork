import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getAppUser } from "../../lib/app-auth";
import AuthForm from "../auth-form";

export const dynamic = "force-dynamic";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; verified?: string; reset?: string; switch?: string }> }) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") redirect("/");
  const { next, verified, reset, switch: switchAccount } = await searchParams;
  const user = await getAppUser();
  if (user && verified !== "1" && switchAccount !== "1") redirect(user.mustChangePassword ? "/change-password" : user.userId ? "/" : "/admin");
  return <AuthForm mode="login" next={next} notice={reset === "1" ? "Password changed. Sign in with your new password." : verified === "1" ? "Email verified. Sign in with that email to open your workspace." : switchAccount === "1" ? "Sign in with another account to switch workspaces." : undefined} />;
}
