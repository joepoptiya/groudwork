import { redirect } from "next/navigation";
import { getAppUser } from "../../lib/app-auth";
import AuthForm from "../auth-form";

export const dynamic = "force-dynamic";
export default async function SignupPage() {
  const user = await getAppUser();
  if (user) redirect(user.userId ? "/" : "/admin");
  return <AuthForm mode="signup" />;
}
