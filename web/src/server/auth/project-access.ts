export type ProjectRole = "owner" | "admin" | "contributor" | "viewer";
export type ProjectSpecialty = "agent" | "contractor" | "financing" | "analyst";
export type ProjectGrant = "view_analysis" | "edit_analysis" | "view_costing" | "edit_costing" | "view_financing" | "edit_financing" | "edit_property" | "view_tasks" | "view_contacts" | "view_team";
export type ProjectAccess = { propertyId: string; role: ProjectRole; specialty: ProjectSpecialty | null; grants: ProjectGrant[]; workspaceOverride: boolean };

/** What this person may do with one project. The browser uses it only to show or hide things. */
export type ProjectPermissions = Record<"editProperty" | "refresh" | "viewTasks" | "editTasks" | "viewAnalysis" | "editAnalysis" | "viewCosting" | "editCosting" | "viewTeam" | "manageTeam" | "openSettings", boolean>;

export function projectPermissions(access: ProjectAccess): ProjectPermissions {
  return {
    editProperty: canProject(access, "edit_property"),
    refresh: canProject(access, "refresh"),
    viewTasks: canProject(access, "view_tasks"),
    editTasks: canProject(access, "tasks_write"),
    viewAnalysis: canProject(access, "view_analysis"),
    editAnalysis: canProject(access, "edit_analysis"),
    viewCosting: canProject(access, "view_costing"),
    editCosting: canProject(access, "edit_costing"),
    viewTeam: canProject(access, "view_team"),
    manageTeam: canProject(access, "manage"),
    openSettings: access.workspaceOverride,
  };
}

export const isProjectManager = (access: ProjectAccess) => access.workspaceOverride || access.role === "owner" || access.role === "admin";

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
