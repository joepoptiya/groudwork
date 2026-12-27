import { redirect } from "next/navigation";

// Old address. The home page adds the workspace, after signing in if needed.
export default async function OldProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/?project=${encodeURIComponent(id)}`);
}
