import { requireAppUser } from "../../../lib/app-auth";
import PropertyDetails from "../../property-details";
import { notFound } from "next/navigation";
import { getProjectAccess, canProject, isWorkspaceManager } from "../../../lib/project-access";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireAppUser(`/projects/${encodeURIComponent(id)}`);
  const access = await getProjectAccess(user, id);
  if (!access) notFound();
  return <PropertyDetails id={id} canWrite={canProject(access, "edit_property")} canRefresh={canProject(access, "refresh")} canViewTasks={canProject(access, "view_tasks")} canEditTasks={canProject(access, "tasks_write")} canViewAnalysis={canProject(access, "view_analysis")} canEditAnalysis={canProject(access, "edit_analysis")} canViewCosting={canProject(access, "view_costing")} canEditCosting={canProject(access, "edit_costing")} canViewTeam={canProject(access, "view_team")} canConfigure={isWorkspaceManager(user)} canManageTeam={canProject(access, "manage")} />;
}
