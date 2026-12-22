import { requireAppUser } from "../../../lib/app-auth";
import PropertyDetails from "../../property-details";
import { env } from "cloudflare:workers";
import { getLocalProject } from "../../../lib/crm-local-project";
import { notFound, redirect } from "next/navigation";
import { getProjectAccess, canProject, isWorkspaceManager } from "../../../lib/project-access";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authorization = env.GROUNDWORK_LOCAL_CRM_ENABLED === "1"
    ? await localAccess(id)
    : await legacyAccess(id);
  const { access, canConfigure } = authorization;
  if (!access) notFound();
  return <PropertyDetails id={id} canWrite={canProject(access, "edit_property")} canRefresh={canProject(access, "refresh")} canViewTasks={canProject(access, "view_tasks")} canEditTasks={canProject(access, "tasks_write")} canViewAnalysis={canProject(access, "view_analysis")} canEditAnalysis={canProject(access, "edit_analysis")} canViewCosting={canProject(access, "view_costing")} canEditCosting={canProject(access, "edit_costing")} canViewTeam={canProject(access, "view_team")} canConfigure={canConfigure} canManageTeam={canProject(access, "manage")} />;
}

async function localAccess(id: string) {
  const result = await getLocalProject(id);
  if (result.status === 401) redirect("/");
  if (result.status !== 200) notFound();
  return { access: result.access, canConfigure: result.access.workspaceOverride };
}

async function legacyAccess(id: string) {
  const user = await requireAppUser(`/projects/${encodeURIComponent(id)}`);
  return { access: await getProjectAccess(user, id), canConfigure: isWorkspaceManager(user) };
}
