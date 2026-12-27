"use client";

import TeamScreen from "@/features/team/team-screen";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export default function TeamPage() {
  const { workspaceManager } = useWorkspace();
  if (!workspaceManager) return <div className="alert notice">Only workspace owners and admins can manage the team.</div>;
  return <TeamScreen />;
}
