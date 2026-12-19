import { env } from "cloudflare:workers";
import type { WorkspaceUser } from "./app-auth";

export type ProjectRole = "owner" | "admin" | "contributor" | "viewer";
export type ProjectSpecialty = "agent" | "contractor" | "financing" | "analyst";
export type ProjectGrant = "view_analysis" | "edit_analysis" | "view_costing" | "edit_costing" | "view_financing" | "edit_financing" | "edit_property" | "view_tasks" | "view_contacts" | "view_team";
export type ProjectAccess = { propertyId: string; role: ProjectRole; specialty: ProjectSpecialty | null; grants: ProjectGrant[]; workspaceOverride: boolean };

export const isWorkspaceManager = (user: WorkspaceUser) => user.role === "owner" || user.role === "admin";
export const isProjectManager = (access: ProjectAccess) => access.workspaceOverride || access.role === "owner" || access.role === "admin";
export const mayDeleteProject = (user: WorkspaceUser) => isWorkspaceManager(user);

export async function mayCreateProject(user: WorkspaceUser): Promise<boolean> {
  if (isWorkspaceManager(user)) return true;
  const row = await env.DB?.prepare("SELECT can_create_projects FROM workspace_members WHERE workspace_id = ? AND user_id = ? AND status = 'active'")
    .bind(user.userId, user.id).first<{ can_create_projects: number }>();
  return row?.can_create_projects === 1;
}

export async function getProjectAccess(user: WorkspaceUser, propertyId: string): Promise<ProjectAccess | null> {
  const row = await env.DB?.prepare("SELECT p.id, pm.role, pm.specialty, pm.grants_json FROM properties p LEFT JOIN project_members pm ON pm.property_id = p.id AND pm.user_id = ? WHERE p.id = ? AND p.user_id = ?")
    .bind(user.id, propertyId, user.userId).first<{ id: string; role: ProjectRole | null; specialty: ProjectSpecialty | null; grants_json: string | null }>();
  if (!row || (!row.role && !isWorkspaceManager(user))) return null;
  let grants: ProjectGrant[] = [];
  try { const parsed = JSON.parse(row.grants_json || "[]"); if (Array.isArray(parsed)) grants = parsed.filter((item): item is ProjectGrant => typeof item === "string"); } catch { /* Invalid grants grant no access. */ }
  return { propertyId, role: row.role || "admin", specialty: row.specialty, grants, workspaceOverride: isWorkspaceManager(user) };
}

export function canProject(access: ProjectAccess, action: ProjectGrant | "view" | "manage" | "refresh" | "stage" | "tasks_write" | "contacts_write"): boolean {
  if (action === "view") return true;
  if (action === "manage" || action === "refresh" || action === "stage") return isProjectManager(access);
  if (isProjectManager(access)) return true;
  if (access.role === "viewer") return action.startsWith("view_") && access.grants.includes(action as ProjectGrant);
  if (action === "view_tasks" || action === "view_contacts" || action === "view_team") return true;
  if (action.startsWith("view_") && access.grants.includes(action.replace("view_", "edit_") as ProjectGrant)) return true;
  if (action === "tasks_write" || action === "contacts_write") return access.role === "contributor";
  if (action === "edit_property" && access.specialty === "agent") return true;
  if (action === "edit_analysis" && access.specialty === "analyst") return true;
  if (action === "edit_costing" && access.specialty === "contractor") return true;
  if (action === "edit_financing" && access.specialty === "financing") return true;
  if (action === "view_analysis" && (access.specialty === "analyst" || access.specialty === "financing")) return true;
  if (action === "view_costing" && (access.specialty === "contractor" || access.specialty === "analyst" || access.specialty === "financing")) return true;
  if (action === "view_financing" && access.specialty === "financing") return true;
  return access.grants.includes(action as ProjectGrant);
}
