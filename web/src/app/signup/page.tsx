import { redirect } from "next/navigation";
import LocalCrm from "../../features/workspace/local-crm";

export const dynamic = "force-dynamic";
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ __clerk_status?: string }> }) {
  if (!process.env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")) redirect("/");
  const { __clerk_status: status } = await searchParams;
  return <LocalCrm publishableKey={process.env.CLERK_PUBLISHABLE_KEY} signUp={status !== "sign_in"} />;
}
