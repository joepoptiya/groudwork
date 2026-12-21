import { env } from "cloudflare:workers";
import { redirect } from "next/navigation";
import { getAppUser } from "../../lib/app-auth";
import AuthForm from "../auth-form";

export const dynamic = "force-dynamic";
export default async function ChangePasswordPage() {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") redirect("/");
  const user = await getAppUser();
  if (!user) redirect("/login");
  return <AuthForm mode="change" forced={user.mustChangePassword} />;
}
