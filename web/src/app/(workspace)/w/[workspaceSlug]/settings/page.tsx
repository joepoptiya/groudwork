"use client";

import SettingsScreen from "@/features/settings/settings-screen";
import { useWorkspace } from "@/features/workspace/workspace-provider";

export default function SettingsPage() {
  const { workspaceManager, canCreateProject, openModal } = useWorkspace();
  if (!workspaceManager) return <div className="alert notice">Only workspace owners and admins can open settings.</div>;
  return <SettingsScreen canCreateProject={canCreateProject} openModal={openModal} />;
}
