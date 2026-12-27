import { canManageLocalClerkOrganization, getLocalClerkManagement, publishLocalRole, type RoleProjection } from "../../../../server/auth/clerk-management";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "../../../../server/data/workspace";
import { sameOrigin } from "../../../../server/auth/request";

const fail = (error: string, status: number) => Response.json({ error }, { status });

export { updateLocalMember as POST, updateLocalMember as DELETE };

type TeamRow = { user_id: string; name: string; email: string; role: string; can_create_projects: number };

export async function GET(request: Request) {
  const access = await getLocalWorkspaceContext(request);
  if (access.status !== 200) return fail("Workspace access is unavailable.", access.status);
  try {
    const { sql, context } = openLocalWorkspaceDatabase(access.databaseUrl, access.claims);
    const [, , manager, team] = await sql.transaction([...context(),
      sql`SELECT public.gw_workspace_manager() AS allowed`, sql`SELECT * FROM public.gw_crm_workspace_team()`,
    ], { readOnly: true });
    if (!manager[0]?.allowed) return fail("Workspace admin access required.", 403);
    const canManageOrganization = canManageLocalClerkOrganization(access.claims.org_id);
    const clerkReady = canManageOrganization && process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") === true;
    const isOwner = access.claims.gw_wr === "owner";
    return Response.json({
      canManageOrganization,
      canInvite: clerkReady,
      members: (team as TeamRow[]).map(row => ({
        id: row.user_id, name: row.name, email: row.email, role: row.role,
        canCreateProjects: !!row.can_create_projects,
        canManage: row.role === "member" || (row.role === "admin" && isOwner),
        canChangeRole: clerkReady && isOwner,
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Could not load the team.", 503);
  }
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
