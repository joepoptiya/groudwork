import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import WorkspaceEntry from "@/features/workspace/workspace-entry";

export const dynamic = "force-dynamic";

// Shared by every workspace page. The slug only says which workspace to open: the server checks access on every request.
export default async function WorkspaceLayout({ children, params }: { children: ReactNode; params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await params;
  const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
  if (!publishableKey?.startsWith("pk_test_")) redirect("/");
  return <WorkspaceEntry key={workspaceSlug} publishableKey={publishableKey} slug={workspaceSlug}>{children}</WorkspaceEntry>;
}
