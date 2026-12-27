import LocalCrm from "../features/workspace/local-crm";

export const dynamic = "force-dynamic";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ __clerk_status?: string }>;
}) {
  if (!process.env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")) {
    return (
      <main className="auth-page">
        <p>Set the Clerk development publishable key to open the local CRM.</p>
      </main>
    );
  }
  const { __clerk_status: status } = await searchParams;
  return (
    <LocalCrm
      publishableKey={process.env.CLERK_PUBLISHABLE_KEY}
      signUp={status === "sign_up"}
    />
  );
}
