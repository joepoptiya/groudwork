import { getLocalProject } from "../../../../../server/data/project";
import { sameOrigin } from "../../../../../server/auth/request";
import { canProject, type ProjectGrant, type ProjectRole, type ProjectSpecialty } from "../../../../../server/auth/project-access";

type Context = { params: Promise<{ id: string }> };
const roles = new Set<ProjectRole>(["owner", "admin", "contributor", "viewer"]);
const specialties = new Set<ProjectSpecialty>(["agent", "contractor", "financing", "analyst"]);
const grants = new Set<ProjectGrant>(["view_analysis", "edit_analysis", "view_costing", "edit_costing", "view_financing", "edit_financing", "edit_property", "view_tasks", "view_contacts", "view_team"]);
const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  const project = await getLocalProject(id, request);
  if (project.status !== 200) return fail("Project team is unavailable.", project.status);
  if (!canProject(project.access, "view_team")) return fail("Project team access required.", 403);
  const { sql, context } = project;
  const [, , members] = await sql.transaction([...context(), sql`SELECT * FROM public.gw_crm_project_team(${id})`], { readOnly: true });
  return Response.json({ members }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const { id } = await params;
  const local = await getLocalProject(id, request);
  if (local.status !== 200) return fail("Project team is unavailable.", local.status);
  if (!canProject(local.access, "manage")) return fail("Project management access required.", 403);
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid request body.", 400); }
  const userId = typeof body.userId === "string" ? body.userId : "";
  const role = body.role as ProjectRole;
  const specialty = body.specialty === "" || body.specialty == null ? null : body.specialty as ProjectSpecialty;
  const selectedGrants = Array.isArray(body.grants) ? body.grants : [];
  if (!userId || !roles.has(role) || (specialty && !specialties.has(specialty)) || selectedGrants.some(item => !grants.has(item))) return fail("Choose a valid role, specialty, and module grants.", 400);
  if (specialty && role !== "contributor") return fail("Specialties apply to contributors only.", 400);
  if (role === "viewer" && selectedGrants.some(item => String(item).startsWith("edit_"))) return fail("Viewers cannot receive edit grants.", 400);
  return changeLocalMember(local, userId, role, specialty, selectedGrants);
}

export async function DELETE(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const local = await getLocalProject((await params).id, request);
  if (local.status !== 200) return fail("Project team is unavailable.", local.status);
  const body = await request.json().catch(() => null) as { userId?: string } | null;
  if (typeof body?.userId !== "string" || !body.userId) return fail("Choose a user.", 400);
  return changeLocalMember(local, body.userId, null, null, []);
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
