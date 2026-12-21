import { getLocalProject } from "../../../../../lib/crm-local-project";
import { env } from "cloudflare:workers";
import { getWorkspaceUser, sameOrigin } from "../../../../../lib/app-auth";
import { canProject, getProjectAccess, type ProjectGrant, type ProjectRole, type ProjectSpecialty } from "../../../../../lib/project-access";

type Context = { params: Promise<{ id: string }> };
const roles = new Set<ProjectRole>(["owner", "admin", "contributor", "viewer"]);
const specialties = new Set<ProjectSpecialty>(["agent", "contractor", "financing", "analyst"]);
const grants = new Set<ProjectGrant>(["view_analysis", "edit_analysis", "view_costing", "edit_costing", "view_financing", "edit_financing", "edit_property", "view_tasks", "view_contacts", "view_team"]);
const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    const { id } = await params;
    const project = await getLocalProject(id, request);
    if (project.status !== 200) return fail("Project team is unavailable.", project.status);
    if (!canProject(project.access, "view_team")) return fail("Project team access required.", 403);
    const { sql, context } = project;
    const [, , members] = await sql.transaction([...context(), sql`SELECT * FROM public.gw_crm_project_team(${id})`], { readOnly: true });
    return Response.json({ members }, { headers: { "Cache-Control": "no-store" } });
  }
  const user = await getWorkspaceUser();
  if (!user) return fail("Sign in required.", 401);
  const { id } = await params;
  const access = await getProjectAccess(user, id);
  if (!access) return fail("Project not found.", 404);
  if (!canProject(access, "view_team")) return fail("Project team access required.", 403);
  const members = await env.DB!.prepare("SELECT u.id AS user_id, u.name, u.email, pm.role, pm.specialty, pm.grants_json FROM workspace_members wm JOIN app_users u ON u.id = wm.user_id LEFT JOIN project_members pm ON pm.user_id = u.id AND pm.property_id = ? WHERE wm.workspace_id = ? AND wm.status = 'active' ORDER BY CASE pm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 WHEN 'contributor' THEN 2 WHEN 'viewer' THEN 3 ELSE 4 END, u.name")
    .bind(id, user.userId).all();
  return Response.json({ members: canProject(access, "manage") ? members.results : members.results.filter(row => !!row.role) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const { id } = await params;
  const local = env.GROUNDWORK_LOCAL_CRM_ENABLED === "1" ? await getLocalProject(id, request) : null;
  if (local && local.status !== 200) return fail("Project team is unavailable.", local.status);
  const user = local ? null : await getWorkspaceUser();
  if (!local && !user) return fail("Sign in required.", 401);
  const access = local?.access ?? (user ? await getProjectAccess(user, id) : null);
  if (!access || !canProject(access, "manage")) return fail("Project management access required.", 403);
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid request body.", 400); }
  const userId = typeof body.userId === "string" ? body.userId : "";
  const role = body.role as ProjectRole;
  const specialty = body.specialty === "" || body.specialty == null ? null : body.specialty as ProjectSpecialty;
  const selectedGrants = Array.isArray(body.grants) ? body.grants : [];
  if (!userId || !roles.has(role) || (specialty && !specialties.has(specialty)) || selectedGrants.some(item => !grants.has(item))) return fail("Choose a valid role, specialty, and module grants.", 400);
  if (specialty && role !== "contributor") return fail("Specialties apply to contributors only.", 400);
  if (role === "viewer" && selectedGrants.some(item => String(item).startsWith("edit_"))) return fail("Viewers cannot receive edit grants.", 400);
  if (local) return changeLocalMember(local, userId, role, specialty, selectedGrants);
  if (!user) return fail("Sign in required.", 401);
  const db = env.DB!;
  const workspaceMember = await db.prepare("SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ? AND status = 'active'").bind(user.userId, userId).first<{ id: string }>();
  if (!workspaceMember) return fail("Choose an active workspace member.", 400);
  const current = await db.prepare("SELECT role FROM project_members WHERE property_id = ? AND user_id = ?").bind(id, userId).first<{ role: string }>();
  if (current?.role === "owner" && role !== "owner") return fail("Transfer project ownership before changing this role.", 409);
  if (role === "owner" && access.role !== "owner" && !access.workspaceOverride) return fail("Only the project owner or a workspace manager can transfer ownership.", 403);
  const now = new Date().toISOString();
  const upsert = db.prepare("INSERT INTO project_members (id, property_id, user_id, role, specialty, grants_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(property_id, user_id) DO UPDATE SET role = excluded.role, specialty = excluded.specialty, grants_json = excluded.grants_json")
    .bind(crypto.randomUUID(), id, userId, role, specialty, JSON.stringify(selectedGrants), now);
  try {
    if (role === "owner" && current?.role !== "owner") await db.batch([
      db.prepare("UPDATE project_members SET role = 'admin' WHERE property_id = ? AND role = 'owner'").bind(id),
      upsert,
    ]);
    else await upsert.run();
    return Response.json({ ok: true });
  } catch { return fail("Could not update project access.", 500); }
}

export async function DELETE(request: Request, { params }: Context) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") {
    if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
    const local = await getLocalProject((await params).id, request);
    if (local.status !== 200) return fail("Project team is unavailable.", local.status);
    const body = await request.json().catch(() => null) as { userId?: string } | null;
    if (typeof body?.userId !== "string" || !body.userId) return fail("Choose a user.", 400);
    return changeLocalMember(local, body.userId, null, null, []);
  }
  const user = await getWorkspaceUser();
  if (!user) return fail("Sign in required.", 401);
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const { id } = await params;
  const access = await getProjectAccess(user, id);
  if (!access || !canProject(access, "manage")) return fail("Project management access required.", 403);
  const body = await request.json() as { userId?: string };
  if (!body.userId) return fail("Choose a user.", 400);
  const result = await env.DB!.prepare("DELETE FROM project_members WHERE property_id = ? AND user_id = ? AND role <> 'owner'").bind(id, body.userId).run();
  if (!result.meta.changes) return fail("Assignment not found or the user owns this project.", 409);
  return Response.json({ ok: true });
}

async function changeLocalMember(local: Extract<Awaited<ReturnType<typeof getLocalProject>>, { status: 200 }>,
  userId: string, role: ProjectRole | null, specialty: ProjectSpecialty | null, selectedGrants: ProjectGrant[]) {
  if (!canProject(local.access, "manage")) return fail("Project management access required.", 403);
  const { sql, context, access } = local;
  try {
    const [, , rows] = await sql.transaction([...context(),
      sql`SELECT public.gw_crm_change_project_team(${access.propertyId}, ${crypto.randomUUID()}, ${userId},
        ${role}, ${specialty}, ${JSON.stringify(selectedGrants)}, ${new Date().toISOString()}) AS changed`,
    ]);
    return rows[0]?.changed ? Response.json({ ok: true }) : fail("Transfer ownership before changing or removing the owner.", 409);
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "42501") return fail("Project management access required.", 403);
    if (code === "22023") return fail("Choose an active workspace member and role.", 400);
    return fail("Could not update project access.", 503);
  }
}
