import { env } from "cloudflare:workers";
import { sameOrigin } from "../../../../lib/app-auth";
import { canManageLocalClerkOrganization, getLocalClerkManagement, publishLocalRole, type RoleProjection } from "../../../../lib/crm-clerk-management";
import { getLocalWorkspaceContext, openLocalWorkspaceDatabase } from "../../../../lib/crm-local-workspace";

export async function POST(request: Request) {
  if (env.GROUNDWORK_LOCAL_CRM_ENABLED !== "1") return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const access = await getLocalWorkspaceContext(request);
  if (access.status !== 200) return new Response(null, { status: access.status });
  if (!canManageLocalClerkOrganization(access.claims.org_id)) return new Response(null, { status: 409 });
  const clerk = getLocalClerkManagement();
  if (!clerk) return new Response(null, { status: 503 });

  try {
    const { sql, context } = openLocalWorkspaceDatabase(access.databaseUrl, access.claims);
    const [, , rows] = await sql.transaction([...context(), sql`SELECT * FROM public.gw_crm_role_projection()`], { readOnly: true });
    let current = rows[0] as RoleProjection | undefined;
    if (!current) {
      const currentClerkMembership = await clerk.organizations.getOrganizationMembershipList({
        organizationId: access.claims.org_id, userId: [access.claims.sub], limit: 1,
      });
      const membership = currentClerkMembership.data[0];
      if (!membership || membership.organization.id !== access.claims.org_id ||
          membership.publicUserData?.userId !== access.claims.sub || !Number.isSafeInteger(membership.createdAt)) {
        return new Response(null, { status: 403 });
      }
      const [, , restored, projection] = await sql.transaction([...context(),
        sql`SELECT public.gw_crm_restore_reinvited_member(${membership.createdAt}, ${crypto.randomUUID()}, ${new Date().toISOString()}) AS restored`,
        sql`SELECT * FROM public.gw_crm_role_projection()`,
      ]);
      if (restored[0]?.restored) current = projection[0] as RoleProjection | undefined;
    }
    if (!current) return new Response(null, { status: 403 });
    await publishLocalRole(clerk, current);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
