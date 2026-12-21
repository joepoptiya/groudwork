import { canManageLocalClerkOrganization, getLocalClerkManagement, publishLocalRole, type RoleProjection } from "../../../../lib/crm-clerk-management";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "../../../../lib/crm-local-workspace";
import { env } from "cloudflare:workers";
import { getWorkspaceUser, sameOrigin } from "../../../../lib/app-auth";
import { isWorkspaceManager } from "../../../../lib/project-access";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return updateLocalMember(request);
  const actor = await getWorkspaceUser();
  if (!actor || !isWorkspaceManager(actor)) return fail("Workspace admin access required.", 403);
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const body = await request.json() as { userId?: string; role?: string; canCreateProjects?: boolean };
  if (!body.userId || !["owner", "admin", "member"].includes(body.role || "")) return fail("Choose a valid workspace member and role.", 400);
  const db = env.DB!;
  const target = await db.prepare("SELECT role, status FROM workspace_members WHERE workspace_id = ? AND user_id = ?").bind(actor.userId, body.userId).first<{ role: string; status: string }>();
  if (!target) return fail("Workspace member not found.", 404);
  if (body.role === "owner" && target.status !== "active") return fail("The new owner must complete their first login before ownership transfers.", 409);
  if (actor.role !== "owner" && (target.role !== "member" || body.role !== "member")) return fail("Only the workspace owner can change admin roles.", 403);
  if (target.role === "owner" && body.role !== "owner") return fail("Transfer ownership before changing the owner's role.", 409);
  if (body.role === "owner" && actor.role !== "owner") return fail("Workspace owner access required.", 403);
  try {
    if (body.role === "owner" && target.role !== "owner") await db.batch([
      db.prepare("UPDATE workspace_members SET role = 'admin' WHERE workspace_id = ? AND role = 'owner'").bind(actor.userId),
      db.prepare("UPDATE workspace_members SET role = 'owner', can_create_projects = 1 WHERE workspace_id = ? AND user_id = ?").bind(actor.userId, body.userId),
    ]);
    else await db.prepare("UPDATE workspace_members SET role = ?, can_create_projects = ? WHERE workspace_id = ? AND user_id = ?")
      .bind(body.role, body.canCreateProjects ? 1 : 0, actor.userId, body.userId).run();
    return Response.json({ ok: true });
  } catch { return fail("Could not update workspace access.", 500); }
}

export async function DELETE(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED === "1") return updateLocalMember(request);
  const actor = await getWorkspaceUser();
  if (!actor || !isWorkspaceManager(actor)) return fail("Workspace admin access required.", 403);
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const body = await request.json() as { userId?: string };
  if (!body.userId || body.userId === actor.id) return fail("Choose another member.", 400);
  const db = env.DB!;
  const target = await db.prepare("SELECT m.role, u.email FROM workspace_members m JOIN app_users u ON u.id = m.user_id WHERE m.workspace_id = ? AND m.user_id = ?")
    .bind(actor.userId, body.userId).first<{ role: string; email: string }>();
  if (!target) return fail("Workspace member not found.", 404);
  if (target.role === "owner" || (target.role === "admin" && actor.role !== "owner")) return fail("Transfer ownership or ask the workspace owner to remove this admin.", 403);
  const ownership = await db.prepare("SELECT COUNT(*) AS count FROM project_members WHERE user_id = ? AND role = 'owner'").bind(body.userId).first<{ count: number }>();
  if (ownership?.count) return fail("Transfer this member's project ownership before removing them.", 409);
  await db.batch([
    db.prepare("DELETE FROM project_members WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM app_sessions WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM email_verifications WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").bind(body.userId),
    db.prepare("DELETE FROM workspace_members WHERE workspace_id = ? AND user_id = ?").bind(actor.userId, body.userId),
    db.prepare("DELETE FROM app_users WHERE id = ? AND is_system_admin = 0").bind(body.userId),
  ]);
  return Response.json({ ok: true });
}

async function updateLocalMember(request: Request) {
  if (!sameOrigin(request)) return fail("Invalid request origin.", 403);
  const access = await getLocalWorkspaceContext(request);
  if (access.status !== 200) return fail("Workspace access is unavailable.", access.status);
  const body = await request.json().catch(() => null) as { userId?: string; role?: string; canCreateProjects?: boolean } | null;
  if (typeof body?.userId !== "string" || !body.userId) return fail("Choose a valid member.", 400);
  try {
    const { sql, context } = openLocalWorkspaceDatabase(access.databaseUrl, access.claims);
    if (request.method === "POST") {
      const [, , team] = await sql.transaction([...context(), sql`SELECT * FROM public.gw_crm_workspace_team()`], { readOnly: true });
      const target = team.find(row => row.user_id === body.userId);
      if (!target) return fail("Workspace member not found.", 404);
      if (body.role !== target.role) {
        if (body.role !== "owner" && body.role !== "admin" && body.role !== "member") return fail("Choose a valid workspace role.", 400);
        if (!canManageLocalClerkOrganization(access.claims.org_id)) return fail("Use a separate Clerk organization to change roles locally.", 409);
        const clerk = getLocalClerkManagement();
        if (!clerk) return fail("Add the Clerk development secret key to enable workspace role changes.", 503);
        const [, , changed] = await sql.transaction([...context(),
          sql`SELECT * FROM public.gw_crm_change_workspace_role(${body.userId}, ${body.role},
            ${body.canCreateProjects === true}, ${crypto.randomUUID()}, ${new Date().toISOString()})`,
        ]);
        if (!changed.length) return fail("Active workspace member not found.", 404);
        try {
          for (const row of changed) await publishLocalRole(clerk, row as RoleProjection);
          return Response.json({ ok: true });
        } catch {
          return fail("The new role is stored. The affected member must refresh their Clerk session to finish restoring access.", 503);
        }
      }
    }
    if (request.method === "POST") {
      const [, , rows] = await sql.transaction([...context(),
        sql`SELECT public.gw_crm_set_project_creation(${body.userId}, ${body.canCreateProjects === true}) AS changed`,
      ]);
      return rows[0]?.changed ? Response.json({ ok: true }) : fail("Workspace member not found.", 404);
    }
    const [, , targets, rows] = await sql.transaction([...context(),
      sql`SELECT u.clerk_user_id, m.status
        FROM public.workspace_members m JOIN public.app_users u ON u.id=m.user_id
        WHERE public.gw_workspace_manager() AND m.workspace_id=public.gw_active_workspace_id() AND m.user_id=${body.userId}`,
      sql`SELECT public.gw_crm_revoke_workspace_user(${body.userId}, ${crypto.randomUUID()}, ${new Date().toISOString()}) AS changed`,
    ]);
    const target = targets[0];
    if (!rows[0]?.changed && target?.status !== "removed") return fail("Workspace member not found.", 404);
    const clerk = canManageLocalClerkOrganization(access.claims.org_id) ? getLocalClerkManagement() : null;
    if (clerk && typeof target?.clerk_user_id === "string") {
      try {
        await clerk.organizations.deleteOrganizationMembership({
          organizationId: access.claims.org_id, userId: target.clerk_user_id,
        });
      } catch (error) {
        if ((error as { status?: number } | null)?.status !== 404) {
          return fail("Groundwork access is revoked. Clerk is still showing this membership.", 503);
        }
      }
    }
    return Response.json({ ok: true });
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "42501") return fail("Workspace admin access required.", 403);
    if (code === "23514") return fail("Transfer ownership before changing or removing this member.", 409);
    return fail("Could not update workspace access.", 503);
  }
}
